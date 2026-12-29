export type AuthPrincipal = {mercuryUserId: string};

/** Keycloak realm에서 Mercury 관리자에게만 부여하는 역할. */
export const MERCURY_ADMIN_ROLE = "mercury-admin";

export type AdminPrincipal = {
  mercuryUserId: string;
  email: string | null;
  displayName: string | null;
};

export type AdminAccess =
  | {authenticated: false; admin: false}
  | {authenticated: true; admin: false; principal: AdminPrincipal}
  | {
      authenticated: true;
      admin: true;
      principal: AdminPrincipal;
      accessToken: string;
    };

declare module "fastify" {
  interface FastifyRequest {
    authPrincipal?: AuthPrincipal;
    adminPrincipal?: AdminPrincipal;
    adminAccessToken?: string;
  }
}
