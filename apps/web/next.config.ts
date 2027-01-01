import type { NextConfig } from "next";
import withPWA from "next-pwa";
import runtimeCaching from "next-pwa/cache";

const pwaConfig = withPWA({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
  // standalone 런타임은 이 서버 전용 manifest를 정적으로 제공하지 않는다.
  buildExcludes: [/app-build-manifest\.json$/],
  runtimeCaching: [
    // 관리자 콘솔과 관리자 API 응답은 서비스워커 캐시에 남기지 않는다.
    {
      urlPattern: ({ url }: { url: URL }) =>
        /^\/admin(?:\/|$)/.test(url.pathname) ||
        /^\/api\/admin(?:\/|$)/.test(url.pathname),
      handler: "NetworkOnly",
    },
    // 팝업 공지 조회·닫기는 닫는 즉시 반영돼야 하므로 캐시하지 않는다.
    {
      urlPattern: ({ url }: { url: URL }) =>
        /^\/api\/notices(?:\/|$)/.test(url.pathname),
      handler: "NetworkOnly",
    },
    {
      urlPattern: ({ url }: { url: URL }) =>
        /\/(?:inbody|users\/me|advice\/(?:today|questions\/today))\/?$/.test(url.pathname),
      handler: "NetworkOnly",
    },
    ...runtimeCaching,
  ],
});

const nextConfig: NextConfig = {
  // standalone은 Docker 빌드 시에만 활성화 (Windows 심링크 권한 문제 회피)
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  reactStrictMode: true,
  transpilePackages: ["@poo-diary/shared", "calendar-mercury-lab"],
  // /api/* → 파드 내부 백엔드로 프록시 (브라우저가 localhost를 쓸 수 없는 문제 해결)
  async rewrites() {
    const defaultPort = process.env.NODE_ENV === "development" ? 3002 : 3001;
    const dest = process.env.INTERNAL_API_URL || `http://localhost:${defaultPort}`;
    return [
      {
        source: "/api/:path*",
        destination: `${dest}/:path*`,
      },
    ];
  },
};

export default pwaConfig(nextConfig);
