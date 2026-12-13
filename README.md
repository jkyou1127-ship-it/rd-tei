# 나만의 리듬게임 서열표

`10.0 + 보너스` 점수를 실시간으로 깎고 올리며 서열을 정리하는 앱.

📖 사용법: [docs/USAGE.md](docs/USAGE.md)

- **점수 조절**: 항목마다 `−0.5 −0.1 −0.05 −0.01 +0.01 +0.05 +0.1 +0.5` 원클릭 버튼 (1/100 정수 연산이라 오차 없음)
- **동점 경고**: 점수가 같은 항목은 빨간 하이라이트 + `⚠ 점수 조정 필요`, 상단에 동점 그룹 수 표시
- **티어 이미지 내보내기**: 티어(S/A/B/C/D, 구간·색 편집 가능)별로 정리한 PNG 저장/공유
- 곡 이미지(자켓) 추가, JSON 백업/복원, 자동 저장(localStorage)

## 로컬 실행
```bash
npm run serve        # 웹앱 http://localhost:8080
npm install && npm start   # 데스크톱(Electron)
```
APK는 Capacitor(`npx cap add android && npx cap sync && cd android && ./gradlew assembleDebug`), EXE는 `npm run dist:win` (Windows에서).
