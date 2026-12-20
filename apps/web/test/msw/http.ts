import type { ProblemCode } from "@oneswasth/shared";
import { HttpResponse, http } from "msw";
import { config } from "../../src/config";
import type { paths } from "../../src/lib/api/schema";

type Method = "get" | "post" | "patch";
type PathsWith<M extends Method> = {
  [P in keyof paths]: paths[P][M] extends undefined | never | null ? never : P;
}[keyof paths] &
  string;

type Operation<P extends keyof paths, M extends Method> = NonNullable<paths[P][M]>;
type JsonContent<R> = R extends { content: { "application/json": infer B } } ? B : never;
type SuccessStatus = 200 | 201;

/** The JSON body of an operation's 200/201 response, from the generated OpenAPI types. */
type ResponseBody<P extends keyof paths, M extends Method> =
  Operation<P, M> extends {
    responses: infer R;
  }
    ? JsonContent<R[Extract<keyof R, SuccessStatus>]>
    : never;

/** The JSON body a request to the operation carries. */
type RequestBody<P extends keyof paths, M extends Method> =
  Operation<P, M> extends {
    requestBody?: { content: { "application/json": infer B } };
  }
    ? B
    : never;

/** What a handler returns: the typed success body, or a prepared `problem(...)` / `noContent()`. */
type Reply<B> = B | Response;
type Resolver<P extends keyof paths, M extends Method> = (call: {
  body: RequestBody<P, M>;
  request: Request;
}) => Reply<ResponseBody<P, M>> | Promise<Reply<ResponseBody<P, M>>>;

const url = (path: string): string => `${config.apiUrl}${path.replace(/\{(\w+)\}/g, ":$1")}`;

/** A problem+json error response, the way the API sends it (ADR §8). */
export const problem = (code: ProblemCode, status: number): Response =>
  HttpResponse.json(
    { type: "about:blank", title: code, status, code, requestId: "req-test" },
    { status, headers: { "content-type": "application/problem+json" } },
  );

/** A 204 response with no body. */
export const noContent = (): Response => new HttpResponse(null, { status: 204 });

function handler<M extends Method>(method: M) {
  return <P extends PathsWith<M>>(path: P, reply: Resolver<P, M> | ResponseBody<P, M>) =>
    http[method](url(path), async ({ request }) => {
      const out =
        typeof reply === "function"
          ? await (reply as Resolver<P, M>)({
              body: (method === "get"
                ? undefined
                : await request
                    .clone()
                    .json()
                    .catch(() => undefined)) as RequestBody<P, M>,
              request,
            })
          : reply;
      return out instanceof Response ? out : HttpResponse.json(out as never);
    });
}

/**
 * Typed handlers for `server.use(...)`. The path and the response/request bodies come from the
 * generated OpenAPI types, so a contract change breaks the mock at typecheck (TEST-WEB-2).
 * Pass a body, or a function (to read the request, change state between calls, or return
 * `problem(...)`).
 */
export const mockApi = { get: handler("get"), post: handler("post"), patch: handler("patch") };
