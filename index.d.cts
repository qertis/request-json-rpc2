import type * as rpc from './index.js' with { 'resolution-mode': 'import' }

declare const requestJsonRpc2: typeof rpc.default

declare namespace requestJsonRpc2 {
  type JSONValue = rpc.JSONValue
  type JSONRPCResponseBase = rpc.JSONRPCResponseBase
  type JSONRPCSuccessResponse = rpc.JSONRPCSuccessResponse
  type JSONRPCErrorResponse = rpc.JSONRPCErrorResponse
  type JSONRPCResponse = rpc.JSONRPCResponse
  type JSONRPCBatchResponse = rpc.JSONRPCBatchResponse
  type JSONRPCRequestBody = rpc.JSONRPCRequestBody
  type JSONRPCRequest = rpc.JSONRPCRequest
  type JSONRPCBatchRequest = rpc.JSONRPCBatchRequest
}

export = requestJsonRpc2
