Discord 봇 연동 가이드

요약:
- 이 프로젝트는 `ollama` 기반 채팅 API를 제공하며, 옵션으로 Discord 봇을 연결할 수 있습니다.

설정 방법:
1. Discord 개발자 포털에서 애플리케이션 생성 후 Bot을 추가합니다.
2. 봇의 `MESSAGE CONTENT INTENT`(메시지 내용 접근)를 활성화해야 합니다.
3. 봇 토큰을 복사하여 프로젝트 루트의 `.env` 파일에 `DISCORD_TOKEN=<your token>`으로 저장합니다. 예시는 `.env.example`에 있습니다.
4. (선택) 프리픽스 변경: `DISCORD_PREFIX` (기본 `!chat `, 뒤에 공백 포함).

명령 사용 방법 (기본):
- Discord에서 봇이 있는 서버에 접속 후, 채널에서 `!chat 안녕` 처럼 입력하면 봇이 답변합니다.

로컬 실행:
1. 의존성 설치:
```
npm install
```
2. 서버 시작:
```
npm start
```

참고: Discord 봇 초대 URL은 다음 형식을 사용합니다. `CLIENT_ID`를 애플리케이션의 클라이언트 ID로 교체하세요.
```
https://discord.com/oauth2/authorize?client_id=CLIENT_ID&scope=bot&permissions=3072
```
