# minidak frontend

Next.js 16.4 (App Router, Cache Components) + TypeScript + Tailwind CSS.

이 버전은 예전 Next.js와 캐시·라우팅 규칙이 다르다. 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 문서를 확인한다 (`AGENTS.md` 참고).

## 실행

백엔드가 `127.0.0.1:8000`에서 실행 중이어야 한다.

```bash
cp .env.example .env.local
npm install
npm run dev
```

## 명령

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | 빌드 (백엔드가 살아 있어야 함) |
| `npm test` | 단위 테스트 (Vitest) |
| `npm run lint` | 린트 |

## lib

| 파일 | 역할 |
|---|---|
| `slugs.ts` | 주소의 영문 이름과 백엔드 코드 대응표. 미리 만들 페이지 목록의 기준 |
| `api.ts` | 백엔드 조회 API 호출과 응답 타입. 결과를 1시간 단위로 캐시 |
| `format.ts` | 가격·날짜 표기 |
| `config.ts` | 서비스 이름, 백엔드 주소 |

## 구현 메모

- **잘못된 주소는 `notFound()`로 처리한다.** Cache Components에서는 `dynamicParams` 설정을 쓸 수 없다.
- **총 비용은 직접 계산하지 않는다.** 백엔드가 준 `total_*` 값을 그대로 쓴다.
- **캐시는 `prices` 프로필(`next.config.ts`)을 쓴다.** 1시간마다 뒤에서 갱신하고, 방문이 없어도 7일까지는 이전 결과를 바로 보여준다. 7일 넘게 방문이 없던 페이지는 다음 방문 때 그 자리에서 새로 만들므로, 그때 백엔드가 죽어 있으면 `app/error.tsx` 화면이 나온다.
- **백신·구·가격 조회에서 404가 오면 빌드를 실패시킨다.** 백엔드 주소를 잘못 넣었을 때 사이트 전체가 조용히 404가 되는 것을 막는다. 백엔드에서 백신을 비활성으로 바꿨다면 `slugs.ts`에서도 뺀다.
- **백엔드 요청은 10초 안에 응답이 없으면 실패한다.**
- **`lib/api.ts`는 서버에서만 쓴다.** `server-only` 표시가 있어서 브라우저 쪽 부품에서 불러오면 빌드가 막힌다.
