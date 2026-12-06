# Lépésfény

Táncjáték a padlón: a telefon (vagy laptop) kamerája figyeli, hova lépsz, egy kis projektor vagy
LED-ek pedig megmutatják, hova kell lépned a zene ütemére.

A pálya egy 3×3-as mezőrács. A középső mező a kiindulóhely; a többi nyolcra kell időben rálépni.
Egy mező előre jelez: a képernyőn / kivetítve egy növekvő négyzet mutatja, mikor kell rálépni
(amikor kitölti a mezőt), LED-en pedig a mező fokozatosan kifényesedik. Rózsaszín a következő lépés,
kék az azutáni. Találat után zöld (tökéletes) vagy sárga (jó), tévesztésnél piros villanás jön.

Az egész egy böngészőben futó weboldal, telepíteni nem kell. A mozgásfelismerés a készüléken fut
(MediaPipe Pose), a kamerakép nem megy sehova.

## Kipróbálás hardver nélkül

Nyisd meg az oldalt, nyomd meg a **Játék** gombot, és érintsd a mezőket – vagy billentyűzetről:
`Q W E / A S D / Z X C`, illetve a nyilak. Így kamera, projektor és LED nélkül is játszható.

## Futtatás

A kamerához a böngésző **https** címet kér (kivétel: `localhost`).

- **Telefonra a legegyszerűbb a GitHub Pages:** a repó *Settings → Pages* oldalán válaszd a
  *Deploy from a branch* lehetőséget és ezt az ágat (`/ (root)` mappa). Pár perc múlva az oldal a
  `https://<felhasználó>.github.io/<repó>/` címen megnyílik a telefonon.
- **Számítógépen:** `npm start` (vagy `python3 -m http.server 8080`), majd `http://localhost:8080`.

Az első kamerás indításkor internet kell: ekkor töltődik le a mozgásfelismerő (kb. 20 MB).

## Összeállítások

### A) Telefon + mini projektor (képernyőtükrözés)

1. A projektor felülről vagy ferdén a padlóra vetít. Tükrözd rá a telefon képernyőjét
   (HDMI-adapter, Chromecast, Miracast/AirPlay – a vezetékes a legkisebb késésű).
2. A telefon állványon áll a pálya előtt, a kamera látja a teljes kivetített négyzetet és téged
   tetőtől talpig.
3. *Kamera kalibrálása* → *Sarokjelölők fotózása*: a telefon 3 másodpercig a számozott sarkokat
   mutatja (ez látszik kivetítve), lefényképezi, majd a fotón sorban rákoppintasz az 1–2–3–4 sarokra.
4. Lépkedj a mezőkön: ha a kiemelt mező követ, *Mentés*.

Ferde vetítésnél a trapéztorzítást a projektor saját korrekciójával érdemes kiegyenesíteni. Ha a
feliratok a játékos felől nézve rossz irányban állnak: *Beállítások → Padlón megjelenő szöveg iránya*.

### B) Laptop + webkamera + projektor második képernyőként

Ugyanaz, de a főablak a laptopon marad, a **Kivetítő ablak** gomb pedig külön ablakot nyit: ezt húzd
át a projektorra, és kattints bele a teljes képernyőhöz. (A két ablaknak ugyanabban a böngészőben
kell futnia.)

### C) Telefon + LED-ek (ESP32, Bluetooth)

A `firmware/lepesfeny_led/` mappában van a vezérlő programja.

- **Alkatrészek:** ESP32 fejlesztőpanel, WS2812B („NeoPixel”) LED-szalag – mezőnként egy darab,
  összesen 9 × `LEDS_PER_PAD` LED –, 5 V-os tápegység (9 × 8 LED-hez 3 A bőven elég a beállított
  fényerőkorláttal), 330 Ω ellenállás az adatvonalra, 1000 µF kondenzátor a táp két sarkára.
- **Bekötés:** táp 5 V → szalag 5 V; táp GND → szalag GND **és** ESP32 GND; ESP32 GPIO 5 → 330 Ω →
  szalag DIN. A szalag az 1. mezőtől (bal felső) soronként halad a 9.-ig; ha kígyózva vezeted, írd
  át a `PAD_ORDER` tömböt.
- **Feltöltés:** Arduino IDE, „ESP32 Dev Module” alaplap, *Adafruit NeoPixel* könyvtár.
- **Csatlakozás:** a főmenüben *LED-ek csatlakoztatása* → válaszd a `Lepesfeny` eszközt. Amíg nincs
  kapcsolat, a középső mező kéken „lélegzik”.
- **Kalibráláskor** a négy sarokmező színe mutatja a sorrendet: 1 piros (bal felső), 2 zöld,
  3 kék, 4 sárga – a fotón a mezőrács külső sarkaira koppints ebben a sorrendben.

A Bluetooth-hoz Chrome kell (Android vagy számítógép). iPhone-on a Safari nem tudja; ott a
projektoros megoldás működik.

### D) Csak telefon

Ragassz fel a padlóra egy kb. 1,5 × 1,5 m-es négyzetet (harmadolva 3×3 mezőre), a telefon képét pedig
tedd ki tévére vagy nézd a telefonon. Kalibráláskor a fotón a négyzet sarkaira koppints:
bal felső → jobb felső → jobb alsó → bal alsó.

## Tippek a jó felismeréshez

- A kamera 2–3 m-ről, kb. derékmagasságból vagy feljebbről, kissé lefelé nézzen; legyen világos.
- A lábfejed mindig látsszon; bő, földig érő nadrág vagy a padlóval egyszínű zokni rontja a felismerést.
- A telefon kalibrálás után ne mozduljon el (ha mégis, kalibrálj újra – fél perc).
- Ha jó ütemre lépve is késést jelez: *Beállítások → Késleltetés-kompenzáció*. Bluetooth-hangszóró
  is okozhat késést; vezetékes hangszóróval pontosabb.
- Egyszerre egy játékost követ.

## Zenék

Három beépített (az alkalmazás által szintetizált) szám van, háromféle nehézséggel. A **Saját zene**
gombbal bármilyen hangfájlt betölthetsz: a tempót (BPM) és az első ütem helyét az alkalmazás megbecsüli,
de kézzel is átírhatod, ha a lépések nem az ütemre esnek.

## Fejlesztés

Nincs build lépés: sima HTML + ES modulok.

| Fájl | Szerep |
| --- | --- |
| `js/main.js` | képernyők, kalibrálás, játékciklus |
| `js/tracker.js` | kamera + lábfelismerés (MediaPipe) |
| `js/homography.js`, `js/feet.js` | kamerakép → padló → melyik mezőn áll a láb |
| `js/game.js` | lépéssor generálása, értékelés, pontozás |
| `js/frames.js` | „padlókép”: mit mutasson a 9 mező (közös a képernyőnek és a LED-nek) |
| `js/floor.js`, `display.html` | rajzolás képernyőre / kivetítő ablakba |
| `js/led.js`, `firmware/` | Bluetooth LE kapcsolat és az ESP32 program |
| `js/music.js`, `js/tempo.js` | beépített zenék, lejátszás, tempófelismerés |

Tesztek: `npm test` (Node 20+).

LED-protokoll: egyetlen írás a `8f5a0002-…` karakterisztikára, 18 bájt = 9 mező × RGB565
(big endian), a bal felső mezőtől soronként.
