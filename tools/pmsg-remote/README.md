# PMSG telefon kumandası

Python 3.9 veya üstüyle depo kökünden `python tools/pmsg-remote/remote.py --open` çalıştırın.
Windows'ta bu klasördeki BASLAT.cmd de aynı işi yapar. Komut penceresini açık bırakın.
Bilgisayarda http://127.0.0.1:8765/ adresinden eşleştirme ekranını açın.
Aynı güvenilir Wi-Fi ağındaki telefondan QR kodunu okutun. Bilgisayarda “Sunumu aç”a basın.
Meet'te yalnızca sunum sekmesini paylaşın. QR bağlantısına sahip olanlar kumandayı
kullanabilir. Oturum sonunda Ctrl+C ile sunucuyu kapatın. Yerel bağlantı HTTP kullanır.

Birden fazla ağ kartı varsa PMSG_LAN_IP ortam değişkenini bilgisayarın Wi-Fi IPv4
adresine ayarlayın. Telefonun bu adresteki TCP 8765 portuna ulaşması gerekir.
Üç boyutlu modeller ve formüller için mevcut sunumun harici kütüphaneleri gerekir.

GitHub Pages yalnızca statik sunumu ve notları yayımlar. Python hizmeti sunumu
yapan bilgisayarda çalışır. Yerel sunucu sync.js kodunu sunumun giriş sayfasına
yanıt verirken ekler. Telefon düğmeleri slayt değiştirir, model söküm adımlarını atlar.
