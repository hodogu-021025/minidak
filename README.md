# minidak

서울 병원급 의료기관의 예방접종 가격을 비교하는 서비스.

데이터 출처: 건강보험심사평가원 비급여진료비정보조회서비스 (공공데이터포털)

## 현재 상태

- 백엔드: DB 모델, 가격 수집 명령, 테스트
- 프론트엔드: 아직 없음

## 구조

```
minidak/
  docker-compose.yml        로컬 개발용 PostgreSQL
  backend/
    config/                 Django 설정
    prices/
      models.py             병원, 항목, 가격, 가격 이력, 이용 기록
      hira.py               심평원 API 호출과 응답 정리 (DB를 모른다)
      sync.py               받아온 가격을 DB에 반영 (API를 모른다)
      management/commands/
        sync_prices.py      위 둘을 이어 주는 수집 명령
      tests/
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
```

## 명령

| 명령 | 설명 |
|---|---|
| `manage.py sync_prices` | 수집 대상 항목 전체의 서울 가격을 받아 DB에 반영 |
| `manage.py sync_prices --item 3Z5200303` | 한 항목만 수집 |
| `manage.py test` | 테스트 실행 |

## 수집 동작

- 항목마다 끝 페이지까지 받고, 받은 건수가 API의 전체 건수와 다르면 그 항목은 반영하지 않는다.
- 한 항목이 어떤 이유로 실패해도 나머지 항목은 계속 수집하고, 실패한 항목의 DB는 수집 전 상태로 둔다.
- 같은 병원이 여러 행으로 오면 최소가는 가장 낮은 값, 최대가는 가장 높은 값으로 합친다.
- 가격이 바뀌면 이전 값을 `PriceHistory`에 사유 "가격 변경"으로 남기고 갱신한다.
- 목록에서 사라진 병원의 가격은 사유 "목록에서 사라짐"으로 이력에 남긴 뒤 지운다.
- 병원 홈페이지가 비어 있거나 심평원 주소이면 빈 값으로 저장한다.
