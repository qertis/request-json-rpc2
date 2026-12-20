const loadDevDependency = dependency => import(dependency);

const VERSION = '2.0';
const INTERNAL_ERROR = -32603;
const GENERAL_ERROR = -32099;
const INVALID_PARAMS = -32602;
const TIMEOUT = -32098;
const ABORTED = -32097;
const INVALID_RESPONSE = -32096;
const HTTP_ERROR = -32095;
const SIGNAL_TIMEOUT = 30000;

const hasError = reply =>
  reply?.id !== undefined &&
  Number.isInteger(reply.error?.code) &&
  typeof reply.error.message === 'string' &&
  !Object.hasOwn(reply, 'result');

const responseError = (batch, status, statusText) => {
  const httpError = status < 200 || status >= 300;
  let code = httpError ? HTTP_ERROR : INVALID_RESPONSE;
  if (!batch) {
    code = status === 404 ? INTERNAL_ERROR : GENERAL_ERROR;
  }
  const message = httpError ? statusText || 'HTTP request failed' : 'Invalid JSON-RPC response';
  return {
    jsonrpc: VERSION,
    id: null,
    error: { code, message: `HTTP ${status}: ${message}` },
  };
};

/**
 * @param {object} obj - object
 * @param {string} obj.url - url
 * @param {object|object[]} obj.body - JSON-RPC request or batch
 * @param {object} [obj.headers] - headers
 * @param {object} [obj.auth] - basic auth
 * @param {object} [obj.signature] - verification Ed25519 signatures
 * @param {string} [obj.credentials] - credentials
 * @param {AbortSignal} [obj.signal] - abort signal
 * @param {RequestRedirect} [obj.redirect] - Fetch redirect policy
 * @param {boolean} [obj.dev] - development
 * @param {object} [app] - Express JS Application
 * @returns {Promise<object|object[]>}
 */
export default async({
  url,
  body,
  headers = {},
  auth,
  signature,
  dev = false,
  credentials = 'omit',
  signal = AbortSignal.timeout(SIGNAL_TIMEOUT),
  redirect,
}, app) => {
  const batch = Array.isArray(body);
  let payload;
  if (batch) {
    if (!body.length) {
      throw new RangeError('JSON-RPC batch must not be empty');
    }
    payload = body.map(({ method, id, params }) => ({
      jsonrpc: VERSION,
      method,
      id,
      params,
    }));
  } else {
    const { method, id, params } = body;
    if (params && typeof params !== 'object') {
      return {
        jsonrpc: VERSION,
        error: {
          code: INVALID_PARAMS,
          message: 'Invalid params',
        },
        id: null,
      };
    }
    payload = {
      jsonrpc: VERSION,
      method,
      id,
      params: params || undefined,
    };
  }

  const fheaders = new Headers(headers);
  if (!fheaders.has('Accept')) {
    fheaders.set('Accept', 'application/json');
  }
  if (!fheaders.has('Content-Type')) {
    fheaders.set('Content-Type', 'application/json');
  }
  if (signature) {
    fheaders.append('Signature', JSON.stringify(signature));
  }
  if (auth?.user && auth.pass) {
    const bytes = new TextEncoder().encode(`${auth.user}:${auth.pass}`);
    const token = bytes.toBase64 ? bytes.toBase64() : btoa(String.fromCharCode(...bytes));
    fheaders.set('Authorization', 'Basic ' + token);
  }

  const notificationsOnly = batch && payload.every(item => item.id === undefined);
  const serialized = JSON.stringify(payload);
  const cancelledBeforeSend = signal.aborted;
  let response;
  try {
    signal.throwIfAborted();
    let reply;
    if ('production' !== process.env.NODE_ENV && dev) {
      if (!app) {
        return Promise.reject({
          jsonrpc: VERSION,
          error: {
            code: INTERNAL_ERROR,
            message: '"app" not found in second argument',
          },
          id: null,
        });
      }
      const { default: supertest } = await loadDevDependency('supertest');
      const post = supertest(app).post(url).set(Object.fromEntries(fheaders));
      if (batch) {
        post.send(serialized);
      } else {
        const parameters = {
          method: 'POST',
          url,
          headers: {
            ...headers,
            'Content-Type': 'application/json; charset=utf-8',
          },
          body,
        };
        if (signature) {
          parameters.headers.Signature = JSON.stringify(signature);
        }
        if (auth) {
          parameters.auth = auth;
        }
        post.send(parameters);
      }
      signal.addEventListener('abort', () => post.req.destroy(), { once: true });
      response = await post.then().finally(() => signal.removeEventListener('abort', () => post.req.destroy()));
      if (notificationsOnly && response.ok && response.text === '') {
        return [];
      }
      reply = response.body;
    } else {
      response = await fetch(url, {
        method: 'POST',
        body: serialized,
        headers: fheaders,
        credentials,
        signal,
        redirect,
      });
      if (notificationsOnly && response.ok && (!response.body || response.headers.get('content-length') === '0')) {
        return [];
      }
      reply = await response.json();
    }

    if (!response.ok) {
      const replies = Array.isArray(reply) ? reply : [reply];
      const errors = replies.filter(hasError);
      if (!errors.length) {
        return responseError(batch, response.status, response.statusText);
      }
      for (const item of errors) {
        item.error.httpStatus = response.status;
      }
    }
    if (batch) {
      if (hasError(reply) && (reply.id === null || !response.ok)) {
        return reply;
      }
      if (!Array.isArray(reply) || !reply.length) {
        return responseError(batch, response.status, response.statusText);
      }
      for (const item of reply) {
        if (hasError(item)) {
          continue;
        }
        if (item?.id === undefined || item.error !== undefined || !Object.hasOwn(item, 'result')) {
          return responseError(batch, response.status, response.statusText);
        }
      }
      return reply;
    }

    if (reply?.name === 'InternalServerError' && !hasError(reply)) {
      return {
        jsonrpc: VERSION,
        error: { code: reply.code, message: reply.message },
        id: null,
      };
    }
    return reply;
  } catch (cause) {
    const httpStatus = response?.status ?? cause?.statusCode;
    let code;
    let message;
    if (signal.aborted) {
      const timeout = signal.reason?.name === 'TimeoutError';
      code = timeout ? TIMEOUT : ABORTED;
      message = timeout ? 'Request timed out' : 'Request aborted';
      if (cancelledBeforeSend) {
        message += ' before sending';
      }
      if (signal.reason?.message) {
        message += `: ${signal.reason.message}`;
      }
    } else if (httpStatus !== undefined && (cause instanceof SyntaxError || httpStatus < 200 || httpStatus >= 300)) {
      return responseError(batch, httpStatus, response?.statusText);
    } else {
      code = GENERAL_ERROR;
      message = cause?.message ?? 'Network request failed';
    }
    if (!batch) {
      code = httpStatus === 404 ? INTERNAL_ERROR : GENERAL_ERROR;
    }
    if (httpStatus !== undefined) {
      message = `HTTP ${httpStatus}: ${message}`;
    }
    return {
      jsonrpc: VERSION,
      id: null,
      error: {
        code,
        message,
      },
    };
  }
};
