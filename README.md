# minidak

서울 병원급 의료기관의 예방접종 가격을 비교하는 서비스.

데이터 출처: 건강보험심사평가원 비급여진료비정보조회서비스 (공공데이터포털)

## 현재 상태

- 백엔드: DB 모델, 가격 수집 명령, 조회·이용 기록 API, 테스트
- 프론트엔드: 홈(백신과 구 고르기), 결과 화면(구별, 서울 전체), 병원 상세, 이용 기록, 검색·공유(사이트맵, 공유 미리보기). 자세한 내용은 [frontend/README.md](frontend/README.md)

## 구조

```
minidak/
  docker-compose.yml        로컬 개발용 PostgreSQL
  backend/
    config/                 Django 설정
    prices/
      models.py             병원, 항목, 가격, 가격 이력, 이용 기록
      hira.py               심평원 API 호출과 응답 정리 (DB를 모른다): 비급여 가격, 병원정보
      sync.py               받아온 가격과 병원정보를 DB에 반영 (API를 모른다)
      serializers.py        API 응답과 입력의 형태
      views.py, urls.py     API 주소와 처리
      management/commands/
        sync_prices.py      위 둘을 이어 주는 수집 명령 (가격)
        sync_hospital_info.py  병원의 주소, 전화번호, 좌표 채우기
      tests/
  frontend/                 Next.js (frontend/README.md 참고)
    app/                    화면
    lib/                    백엔드 호출, 표기 함수, 주소 대응표
```

API 호출과 DB 반영을 나눠 둔 것은 각각을 따로 테스트하기 위해서다. `hira.py`는 네트워크 없이 가짜 응답으로, `sync.py`는 API 없이 만든 행으로 검증한다.

## 로컬 실행

Python 3.14, Docker가 필요하다.

```bash
docker compose up -d
```

```bash
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
```

`backend/.env.example`을 `backend/.env`로 복사하고 `DJANGO_SECRET_KEY`와 `HIRA_SERVICE_KEY`를 채운 뒤:

```bash
.venv/Scripts/python manage.py migrate
.venv/Scripts/python manage.py sync_prices
.venv/Scripts/python manage.py sync_hospital_info
```

`sync_hospital_info`는 공공데이터포털에서 "건강보험심사평가원_병원정보서비스"를 따로 활용신청해야 돌아간다. 인증키는 `HIRA_HOSPINFO_SERVICE_KEY`를 쓰고, 비어 있으면 비급여 서비스와 같은 `HIRA_SERVICE_KEY`를 쓴다. 포털에서 이 서비스의 키가 다르게 보일 때만 따로 넣는다. 신청하지 않은 키로 돌리면 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`로 멈추고 DB는 바꾸지 않는다.

병원정보서비스에서 실제로 겪은 것:

- 전화번호가 `2222-4888`처럼 지역번호 없이 오는 병원이 있다. 휴대폰에서는 지역번호 없이 걸리지 않아서 서울 번호에는 `02-`를 붙인다. `1588-` 같은 대표번호는 그대로 둔다.
- 서버가 바쁘면 HTTP 200에 `resultCode=99`(`No resources currently available in pool`)를 돌려준다. 같은 요청이 곧 다시 되기도 해서, 이 코드는 쉬었다가(5, 15, 30초) 다시 받는다. 비급여 서비스도 같다. 그래도 계속되면 명령이 멈추고 DB는 바꾸지 않으니 나중에 다시 돌린다.
- 응답이 느리다(한 페이지 10~40초).

`DJANGO_DB_CONN_MAX_AGE`(DB 연결을 재사용하는 시간)는 로컬에서 0으로 둔다. 개발 서버는 요청마다 스레드를 새로 만들어서, 재사용을 켜면 닫히지 않은 연결이 쌓인다. 프론트 빌드처럼 요청이 몰리면 PostgreSQL의 연결 한도(100)를 넘겨 500 오류가 난다. 작업 프로세스 수가 고정된 배포 서버에서만 60 정도로 켠다.

## 명령

| 명령 | 설명 |
|---|---|
| `manage.py sync_prices` | 수집 대상 항목 전체의 서울 가격을 받아 DB에 반영 |
| `manage.py sync_prices --item 3Z5200303` | 한 항목만 수집 |
| `manage.py sync_hospital_info` | DB에 있는 서울 병원에 주소, 전화번호, 좌표를 채움. `sync_prices` 다음에 돌린다. DB에 있는 종별(병원, 종합병원 등)만 받아서 의원은 받지 않는다. 요양기호로 연결하고, 맞지 않으면 같은 구의 같은 이름으로 연결한다 |
| `manage.py test` | 테스트 실행 |

## API

| 주소 | 설명 |
|---|---|
| `GET /api/items/` | 백신 목록 |
| `GET /api/districts/?item=코드` | 그 백신의 가격이 있는 구 목록과 구별 병원 수 |
| `GET /api/prices/?item=코드&sggu=구코드` | 가격 요약과 병원 목록. `sggu`를 빼면 전체 |
| `GET /api/hospitals/{id}/` | 병원 상세와 그 병원의 모든 백신 가격 |
| `POST /api/events/` | 이용 기록 저장. 성공하면 204 |

- **총 비용:** 1회 가격에 접종 횟수를 곱한 `total_min_price`, `total_max_price`를 서버가 계산한다.
- **정렬:** 최소가 낮은 순, 같으면 병원 이름순.
- **요약:** 병원마다 최소가를 대표 가격으로 쓰고, 중앙값은 `median_low`로 구해 항상 실제 있는 가격이 나온다. 결과가 0건이면 값이 `null`이다. 종별 필터는 프론트에서 목록만 거르고, 요약은 구 전체 기준으로 고정한다.
- **기준 시각:** `fetched_at`은 그 백신 전체의 마지막 수집 시각이다. 결과가 0건인 구에서도 표시할 수 있다.
- **버튼 표시:** 목록의 `has_homepage`, `has_phone`, `has_location`이 거짓이면 해당 버튼을 숨긴다. 상세에서는 빈 값이 `null`로 온다.
- **캐시:** 성공한 조회 응답은 1시간 캐시를 허용한다.
- **오류:** 형식이 틀린 값은 400, 없는 백신이나 병원은 404.

### 이용 기록

브라우저가 백엔드를 직접 부른다. Next.js 서버를 거치면 방문자 IP가 바뀌어 호출 제한이 제대로 동작하지 않는다.

```json
{
  "visitor_id": "브라우저에 저장한 UUID (필수)",
  "kind": "view_home | view_results | view_hospital | click_map | click_call | click_homepage",
  "item": "백신 코드 (결과 화면 조회에 필수)",
  "hospital": "병원 id (병원 상세 조회와 클릭에 필수)",
  "sggu": "구 코드",
  "source": "유입 경로 (영문 소문자, 숫자, 밑줄 30자 이내)",
  "experiment_group": "실험 그룹 (같은 규칙, 20자 이내)"
}
```

선택 값은 빼거나 `null`이나 빈 문자열로 보내도 된다. `view_home`은 방문 ID와 종류만 있으면 된다.

**핵심 지표:** 결과 화면을 본 방문자(`view_results`) 중 행동 버튼(`click_*`)을 하나라도 누른 방문자의 비율. 방문 ID의 집합끼리 비교해서 구한다. "홈 → 결과 → 클릭" 순서로 단계마다 나누면 틀린다: 결과 화면 주소를 직접 공유하면 홈을 거치지 않는 방문자가 많다.

- **호출 제한:** 같은 IP에서 분당 60회. 횟수는 프로세스 메모리에서만 세고 IP는 DB에 남기지 않는다.
- **프록시 설정:** 배포 환경에서는 `DJANGO_NUM_PROXIES`를 실제 앞단 프록시 개수로 맞춰야 한다. 0이면 X-Forwarded-For를 무시한다.
- **CORS:** 프론트 주소를 `DJANGO_CORS_ALLOWED_ORIGINS`에 넣는다.

## 수집 동작

- 항목마다 끝 페이지까지 받고, 받은 건수가 API의 전체 건수와 다르면 그 항목은 반영하지 않는다.
- 한 항목이 어떤 이유로 실패해도 나머지 항목은 계속 수집하고, 실패한 항목의 DB는 수집 전 상태로 둔다.
- 같은 병원이 여러 행으로 오면 최소가는 가장 낮은 값, 최대가는 가장 높은 값으로 합친다.
- 가격이 바뀌면 이전 값을 `PriceHistory`에 사유 "가격 변경"으로 남기고 갱신한다.
- 목록에서 사라진 병원의 가격은 사유 "목록에서 사라짐"으로 이력에 남긴 뒤 지운다.
- 병원 홈페이지가 비어 있거나 심평원 주소이면 빈 값으로 저장한다.
