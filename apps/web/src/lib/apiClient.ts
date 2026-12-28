import axios from "axios";

export const apiClient = axios.create({
  // 프로덕션: NEXT_PUBLIC_API_URL=/api → Next.js rewrites가 파드 내부로 프록시
  // 로컬 개발: /api를 Next.js가 INTERNAL_API_URL의 개발 API로 프록시
  baseURL: process.env.NEXT_PUBLIC_API_URL || "/api",
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    return Promise.reject(error);
  },
);
