export type AuthPrincipal = {mercuryUserId: string};

declare module "fastify" {
  interface FastifyRequest {
    authPrincipal?: AuthPrincipal;
  }
}
