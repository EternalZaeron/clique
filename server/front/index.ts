export default {
  fetch(req: Request, env: { CORE: Fetcher }): Promise<Response> {
    return env.CORE.fetch(req)
  },
}
