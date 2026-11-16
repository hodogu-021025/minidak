import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  cacheLife: {
    // 백엔드 가격 데이터용 (lib/api.ts). 가격은 하루 한 번 바뀐다.
    // - revalidate: 1시간이 지나면 이전 결과를 바로 보여주고 뒤에서 새로 만든다.
    // - expire: 이 기간 동안 방문이 없으면 다음 방문 때 그 자리에서 새로 만든다.
    //   그때 백엔드가 죽어 있으면 오류 화면이 되므로, 방문이 드문 구별 페이지를 위해 길게 둔다.
    prices: {
      stale: 60 * 5,
      revalidate: 60 * 60,
      expire: 60 * 60 * 24 * 7,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
