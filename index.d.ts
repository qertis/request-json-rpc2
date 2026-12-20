type version = '2.0'

type signature = {
  readonly '@context': string[]
  readonly id: string
  readonly type: string
  readonly controller: string
  readonly expires: string
  readonly publicKeyBase58: string
}

export type JSONValue =
  | null
  | boolean
  | number
  | string
  | JSONValue[]
  | { [key: string]: JSONValue }

export interface JSONRPCResponseBase {
  jsonrpc: version;
  id: string | number | null;
}

export interface JSONRPCSuccessResponse extends JSONRPCResponseBase {
  result: JSONValue;
  error?: never;
}

export interface JSONRPCErrorResponse extends JSONRPCResponseBase {
  error: {
    code: number;
    message: string;
    data?: JSONValue;
    httpStatus?: number;
  };
  result?: never;
}

export type JSONRPCResponse = JSONRPCSuccessResponse | JSONRPCErrorResponse;

export type JSONRPCBatchResponse = JSONRPCResponse[] | JSONRPCErrorResponse

type AuthParams = {
  user: string
  pass: string
}

export interface JSONRPCRequestBody {
  jsonrpc?: version
  id?: string | number | null
  method: string
  params?: object
}

interface RequestOptions {
  url: string
  headers?: Record<string, string>
  auth?: AuthParams
  credentials?: string
  signature?: signature
  signal?: AbortSignal
  redirect?: RequestRedirect
}

export interface JSONRPCRequest extends RequestOptions {
  body: JSONRPCRequestBody
}

export interface JSONRPCBatchRequest extends RequestOptions {
  body: readonly JSONRPCRequestBody[]
}

declare function requestJsonRpc2(request: JSONRPCRequest): Promise<JSONRPCResponse>
declare function requestJsonRpc2(request: JSONRPCBatchRequest): Promise<JSONRPCBatchResponse>
declare function requestJsonRpc2(
  request: JSONRPCRequest | JSONRPCBatchRequest,
): Promise<JSONRPCResponse | JSONRPCBatchResponse>

export default requestJsonRpc2
