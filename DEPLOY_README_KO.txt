SAYWARD PWA 웹 푸시 v7.0.25 — 배포 및 활성화 가이드
대상: https://letssayward.github.io/sayward/

[현재 적용 상태]
- Supabase DB: sayward_push_preferences / sayward_push_subscriptions / sayward_push_deliveries 생성 완료
- 제공 ZIP: 프런트엔드 index.html, sayward-sw.js, sayward-push-client.js, Edge Function 소스 포함
- 실제 갤럭시 푸시: 아직 활성화되지 않음. 이유: GitHub Pages 배포, Edge Function 배포 및 비밀키/예약 스케줄 설정 미완료.

[1] GitHub Pages (letssayward/sayward) 저장소 웹 루트에 업로드:
 index.html                ← 최신 v7.0.24의 전체 기능 포함 v7.0.25
 sayward-sw.js             ← 기존 파일을 반드시 백업 후 교체
 sayward-push-client.js    ← 신규
 아이콘과 manifest 등 기존 파일은 그대로 유지

[2] Supabase Project mxbikxkutmomhmddqlpg에서 Edge Function sayward-push 배포:
 소스: sayward-push-edge.ts (배포 시 index.ts로 지정)
 verify_jwt=false (코드 내부에서 사용자 JWT와 CRON_SECRET을 별도 검증)
 함수 URL: https://mxbikxkutmomhmddqlpg.supabase.co/functions/v1/sayward-push

[3] Supabase Edge Secrets 설정(브라우저나 공개 GitHub에는 넣지 말 것):
 VAPID_PUBLIC_KEY  = web-push generate-vapid-keys로 발급한 공개키
 VAPID_PRIVATE_KEY = 같은 키쌍의 개인키
 VAPID_SUBJECT     = mailto:실제-관리자-이메일
 SAYWARD_PUSH_CRON_SECRET = 임의의 긴 고엔트로피 랜덤 토큰
 SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY는 Supabase 런타임 기본 환경 변수 활용.

[4] 서버에서 매분 /dispatch 엔드포인트에 POST 요청을 보내도록 Cron 구성:
 URL: .../functions/v1/sayward-push/dispatch
 Header: x-sayward-cron-secret: 위 비밀 토큰
 이 요청은 사용자 휴대전화가 꺼져 있어도 예약 푸시 발송을 시작하도록 구성.
 Cron은 Supabase pg_cron + pg_net 또는 외부 보안 스케줄러에서 설정 가능.
 비밀 토큰을 GitHub 공개 워크플로 파일에 직접 넣지 말 것.

[5] 갤럭시 설치형 PWA에서 실행:
 SAYWARD 로그인 → Config → 예약 학습·미학습 재알림 → 시간 설정
 → '알림 허용·기기 등록' → 알림 권한 허용 → 저장
 정상 연결 시 '기기 푸시 등록 및 서버 설정 저장 완료' 표시.

[6] 테스트:
 1. Edge Function /public-key 응답에 configured:true와 공개키가 있는지 확인.
 2. 구독 후 sayward_push_subscriptions에 로그인 계정 행이 만들어지는지 확인.
 3. 예약 시각을 3~5분 후로 조정하고 설정을 저장.
 4. 공식 패턴 세션(예: SAYWARD-MORNING-YYYYMMDD-15Q-V1)이 발행됐는지 확인.
 5. 앱을 닫고 예약 시각 이후 갤럭시 푸시 표시를 확인.
 6. 알림을 누르면 해당 세션의 '공식 학습 JSON 채점 제출' 화면이 열리고 문제 불러오기를 자동 시작함.

[주의 — 현재 기능 범위]
- 알림 클릭으로 해당 공식 세션 ID가 입력되고 문제 목록을 자동 불러옵니다. 새 문제 생성 및 답안 자동 채점 기능은 포함하지 않습니다.
- 공식 세션이 아직 발행되지 않았으면 해당 시각의 푸시 발송은 건너뜁니다.
- 학습 시작 판정은 현재 답안 제출 기록에 의존합니다. 별도 시작 버튼 클릭만으로 재알림이 중지되는 기능은 추가 연동이 필요합니다.
- GitHub Pages 원격 저장소는 이 대화에서 쓰기 권한이 없어 자동 반영되지 않습니다.
- 비밀키 설정 없이 Edge Function을 배포해도 실제 알림은 발송되지 않습니다.
