# GTA Online Garage — PC Enhanced

개인용 GTA Online 차량 수집 관리 웹사이트입니다. 비공식 팬 제작 도구이며 Rockstar Games와 제휴 또는 승인을 받지 않았습니다.

## 실행
1. Node.js LTS 설치
2. 프로젝트 폴더에서 `npm install`
3. `npm run dev`
4. `http://localhost:3000` 접속

## 구현 기능
- 보유 차량 상태를 `localStorage`에 저장하여 새로고침 후 유지
- 차량 상세 모달: 가격, 거래 가격, 최고속도, HSW, 부스터, 획득 방법, 판매 상태, 출처
- 구매 예정 목록 추가/삭제 및 보유 처리 시 자동 제외
- 구매 예정 차량의 예상 총예산 계산 및 차량별 예산 직접 입력
- 판매 중단(단종) 차량 필터 및 판매/획득 상태 구분
- 차량 이미지 업로드/변경/삭제 (브라우저 localStorage, 파일당 2MB 제한)
- 검색, 차종 필터, 모바일 반응형 화면

## 데이터 정확성
`data/vehicles.json`은 기존 프로젝트에서 가져온 3대의 시작용 샘플만 포함합니다. 실제 전체 차량 데이터베이스가 아닙니다. 현재 가격, 속도, 판매 상태, 획득 방법 등 검증되지 않은 항목은 `needs_review` 또는 `unknown`으로 표시하며 임의로 확정하지 않습니다. 새 차량을 추가할 때도 동일한 스키마를 사용하고 검증 출처와 검증 상태를 기록하세요.

## 저장 범위 및 주의
현재 보유/구매예정/예산/이미지는 해당 브라우저와 기기에 저장됩니다. 다른 기기와 동기화되거나 브라우저 데이터를 삭제한 뒤 복구되는 서버 계정 기능은 아직 없습니다. 이미지 데이터도 localStorage 용량 제한을 받으므로 2MB 이하 이미지를 권장합니다.

## 차량 데이터 스키마 확장
각 차량 레코드는 `id`, `name`, `make`, `category`, `price`, `tradePrice`, `topSpeedKmh`, `hsw`, `boost`, `armor`, `availability`, `acquisitionMethod`, `source`, `verificationStatus`, `sourceUrl`, `owned`, `image`, `notes`를 지원합니다.
