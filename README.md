# Feeding Frenzy 2 - Android (Infinix Hot 9 Play)

Engine HTML5 (Canvas, WebView) di atas data asli game (XML stage, sprite Theora+alpha yang sudah didekode, suara, musik MO3) dari `FF2.saf`.
Build: push ke GitHub (repo PRIVATE) -> tab Actions -> "Build APK" -> download artifact `FeedingFrenzy2-apk`.
Aset di `app/src/main/assets/data/` milik game aslinya - jangan dipublish publik.

Kontrol (joystick di layar):
- Joystick kiri: sentuh area kiri layar, geser = arah renang (floating; bisa dibuat fixed di Options).
- DASH (kanan bawah): ngebut. Dekat permukaan air = JUMP, di udara tekan lagi = FLIP (+200).
- INHALE (mulai stage 7): sedot ikan kecil di depan mulut, ada recharge.
- Kena racun (minnow hijau): kontrol kebalik, tap DASH berkali-kali buat muntah.
Back = pause. Mode: Start Game (3 nyawa), Time Attack (jam), Levels (stage yang sudah kebuka).
