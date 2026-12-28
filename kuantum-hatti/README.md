# Josephson ekleminden Josephson eklemine bir kuantum hattı: etkileşimli sunum

49 slayt (36 ana, 1 ayırıcı, 12 ek), 9 adım adım açılan 3B model, 23 etkileşimli şekil. Derleme adımı yoktur; three.js ve KaTeX CDN'den gelir.

- `index.html`: 16:9 çerçeve, telefon ve tablet eşleştirme (Q). `deck.html`: slaytlar.
- `kumanda.html`: telefonda notlar ve kumanda; tablette canlı slayt, parmakla etkileşim, kalemle çizim ve tahta.
- `relay.js`: şifreli aktarım. `kanal.js`: doğrudan (WebRTC) hızlı yol. `lib/cizim.js`: çizim katmanı. `lib/esle.js`: iki ekranın eşlenmesi.
- `lib/fizik.js`: hattın denklemleri. `lib/models/`: 3B modeller. `lib/sims/`: etkileşimli şekiller. `veri/`: 3B sonlu eleman ve mikromanyetik benzetim sonuçları.

Yöntem gösterimidir; yeni bir aygıt ya da ölçülmüş verim iddiası değildir. Örnek değerler: F. Engelhardt vd., Phys. Rev. Applied 18, 044059 (2022). Hazırlanırken yapay zekâ aracı (Claude, Anthropic) kullanıldı.
