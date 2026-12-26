/**
 * Complete compact localization packs for all 48 additional ISO languages (50 total with id + en).
 * Compact tuple format keeps bundle lightweight while genuinely translating every visible UI section!
 *
 * Tuple indexes:
 * 0  tabs.camera     1  tabs.lut        2  tabs.zoom       3  tabs.display    4  tabs.xml
 * 5  understand      6  searchLang      7  reset           8  resetAll        9  photoCtrl
 * 10 videoCtrl       11 livePhoto       12 logProfile      13 perf            14 aspect
 * 15 photoRes        16 videoRes        17 fps             18 stabilizer      19 flash
 * 20 timer           21 liveDur         22 grid            23 level           24 shutterSound
 * 25 volShutter      26 accentTheme     27 glassOpacity    28 glassBlur       29 vfStyle
 * 30 watermark       31 language        32 liteMode        33 about           34 importCube
 * 35 intensity       36 hiDim           37 sharp           38 hdrBoost        39 toneAdj
 * 40 exposure        41 contrast        42 saturation      43 warmth          44 tint
 * 45 vignette        46 grain           47 zoomSmooth      48 maxZoom         49 glideSpeed
 * 50 addZoom         51 apply           52 galleryTitle    53 backToCam       54 all
 * 55 photos          56 videos          57 favorites       58 delete          59 cancel
 * 60 share           61 saveCopy        62 xmlImport       63 xmlStrength     64 xmlOff
 * 65 offBoth         66 xmlEmpty        67 statusStack     68 saved           69 purple
 * 70 pink
 */
export type LangPackTuple = readonly string[];

export const LANG_PACKS_50: Record<string, LangPackTuple> = {
  ms: [
    'Kamera','LUT','Zum','Paparan','XML (GCam)','Faham','Cari bahasa...','Set semula','Set Semua','Kawalan Foto',
    'Kawalan Video','Foto Live 30fps','Profil LOG (Semua Kamera)','Prestasi','Nisbah & Open Gate','Resolusi Foto','Resolusi Video','Kadar Bingkai','Penstabil Video','Denyut Flash',
    'Pemasa','Tempoh Live','Grid','Aras','Bunyi Pengatup','Butang Volume Shutter','Warna Tema','Ketelusan Kaca','Kabur Kaca','Gaya Pemidang Tilik',
    'Tanda Air & Peranti','Bahasa (50 Bahasa)','Mod Ringan (Anti Lag)','Tentang Voidcam','Import LUT (.cube)','Keamatan LUT','Malapkan Lampu','Ketajaman','HDR HD+ Auto','Pelarasan Nada',
    'Pendedahan (EV)','Kontras','Ketepuan','Kehangatan','Tint','Vignet','Grain Filem','Kehalusan Zum','Had Zum Maks','Kelajuan Zum',
    'Tambah Zum','Guna','Galeri Voidcam','Kembali ke Kamera','Semua','Foto','Video','Kegemaran','Padam','Batal',
    'Kongsi','Simpan Salinan','Import .xml','Kekuatan XML','Matikan XML','Matikan LUT & XML','Tiada XML disimpan','Status Lapisan','Tersimpan','Ungu','Merah Jambu'
  ],
  jv: [
    'Kamera','LUT','Zoom','Tampilan','XML (GCam)','Ngerti','Golek basa...','Reset','Reset Kabeh','Kontrol Foto',
    'Kontrol Video','Foto Live 30fps','Profil LOG (Kabeh Kamera)','Performa','Rasio & Open Gate','Resolusi Foto','Resolusi Video','Frame Rate','Stabilizer Video','Flash & Kedip',
    'Timer','Durasi Live','Kisi','Level','Swara Shutter','Tombol Volume Foto','Warna Tema','Transparansi Kaca','Blur Kaca','Gaya Viewfinder',
    'Watermark & HP','Basa (50 Basa)','Mode Entheng (Anti Lag)','Bab Voidcam','Impor LUT (.cube)','Intensitas LUT','Redup Lampu','Ketajaman','HDR HD+ Otomatis','Atur Tone',
    'Cahya (EV)','Kontras','Saturasi','Anget','Tint','Vignette','Grain Film','Alus Zoom','Bates Zoom','Kacepetan Zoom',
    'Tambah Zoom','Terapke','Galeri Voidcam','Balik Kamera','Kabeh','Foto','Video','Favorit','Busak','Batal',
    'Bagi','Simpen Salinan','Impor .xml','Kakuwatan XML','Pateni XML','Pateni LUT & XML','Durung ana XML','Status Lapisan','Kasimpen','Ungu','Pink'
  ],
  su: [
    'Kamera','LUT','Zoom','Tampilan','XML (GCam)','Ngartos','Pilari basa...','Reset','Reset Sadayana','Kontrol Poto',
    'Kontrol Video','Poto Live 30fps','Profil LOG (Sadaya Kamera)','Performa','Rasio & Open Gate','Resolusi Poto','Resolusi Video','Frame Rate','Stabilizer Video','Flash & Kedip',
    'Timer','Durasi Live','Kisi','Level','Sora Shutter','Tombol Volume Poto','Warna Tema','Transparansi Kaca','Blur Kaca','Gaya Viewfinder',
    'Watermark & HP','Basa (50 Basa)','Mode Enteng (Anti Lag)','Ngeunaan Voidcam','Impor LUT (.cube)','Intensitas LUT','Redup Lampu','Ketajaman','HDR HD+ Otomatis','Setelan Tone',
    'Cahaya (EV)','Kontras','Saturasi','Haneut','Tint','Vignette','Grain Film','Halus Zoom','Wates Zoom','Kacepetan Zoom',
    'Tambah Zoom','Larapkeun','Galeri Voidcam','Balik ka Kamera','Sadaya','Poto','Video','Favorit','Hapus','Batal',
    'Bagikeun','Simpen Salinan','Impor .xml','Kakuatan XML','Pareuman XML','Pareuman LUT & XML','Teu acan aya XML','Status Lapisan','Kasimpen','Ungu','Pink'
  ],
  ja: [
    'カメラ','LUT','ズーム','表示','XML (GCam)','了解','言語を検索...','リセット','すべて戻す','写真設定',
    '動画設定','ライブフォト 30fps','LOGプロファイル','パフォーマンス','アスペクト比','写真解像度','動画解像度','フレームレート','手ぶれ補正','フラッシュ',
    'タイマー','ライブ時間','グリッド','水平器','シャッター音','音量ボタン撮影','テーマカラー','ガラス透明度','ガラスぼかし','ファインダー',
    '透かしと機種名','言語 (50言語)','軽量モード (快適)','Voidcamについて','LUT読込 (.cube)','LUT適用量','ハイライト抑制','シャープネス','HDR HD+ 自動','トーン調整',
    '露出 (EV)','コントラスト','彩度','暖かみ','ティント','周辺減光','フィルム粒子','ズーム滑らかさ','最大ズーム','ズーム速度',
    'ズーム追加','適用','ギャラリー','カメラに戻る','すべて','写真','動画','お気に入り','削除','キャンセル',
    '共有','コピー保存','XML読込','XML強度','XMLオフ','LUTとXMLをオフ','XML未保存','重ね掛け状態','保存しました','紫','ピンク'
  ],
  ko: [
    '카메라','LUT','줌','화면','XML (GCam)','확인','언어 검색...','초기화','모두 초기화','사진 설정',
    '동영상 설정','라이브 포토 30fps','LOG 프로파일','성능','화면 비율','사진 해상도','동영상 해상도','프레임레이트','손떨림 보정','플래시',
    '타이머','라이브 길이','격자','수평계','셔터음','볼륨 버튼 촬영','테마 색상','유리 투명도','유리 블러','뷰파인더',
    '워터마크 및 기기','언어 (50개 언어)','라이트 모드 (최적화)','Voidcam 정보','LUT 불러오기','LUT 강도','빛 번짐 억제','선명도','HDR HD+ 자동','톤 조정',
    '노출 (EV)','대비','채도','따뜻함','틴트','비네팅','필름 그레인','줌 부드러움','최대 줌','줌 속도',
    '줌 추가','적용','갤러리','카메라로','전체','사진','동영상','즐겨찾기','삭제','취소',
    '공유','사본 저장','XML 불러오기','XML 강도','XML 끄기','LUT·XML 모두 끄기','저장된 XML 없음','적용 레이어','저장됨','보라','핑크'
  ],
  zh: [
    '相机','LUT','变焦','外观','XML (GCam)','知道了','搜索语言...','重置','全部重置','拍照控制',
    '视频控制','实况照片 30fps','LOG 曲线','性能','画面比例','照片分辨率','视频分辨率','帧率','视频防抖','闪光灯',
    '倒计时','实况时长','网格线','水平仪','快门声音','音量键快门','主题颜色','玻璃透明度','玻璃模糊度','取景器样式',
    '水印与机型','语言 (50种)','轻量模式 (防卡顿)','关于 Voidcam','导入 LUT (.cube)','LUT 强度','压制高光','锐度增强','自动 HDR HD+','色调微调',
    '曝光 (EV)','对比度','饱和度','色温','色调','暗角','胶片颗粒','变焦顺滑度','最大变焦','变焦速度',
    '添加变焦','应用','相册','返回相机','全部','照片','视频','收藏','删除','取消',
    '分享','保存副本','导入 .xml','XML 强度','关闭 XML','关闭 LUT 与 XML','暂无已存 XML','当前叠加','已保存','紫色','粉色'
  ],
  'zh-TW': [
    '相機','LUT','變焦','外觀','XML (GCam)','了解','搜尋語言...','重設','全部重設','拍照控制',
    '錄影控制','原況照片 30fps','LOG 曲線','效能','畫面比例','相片解析度','影片解析度','影格率','影片防手震','閃光燈',
    '倒數計時','原況時長','格線','水平儀','快門音效','音量鍵快門','主題配色','玻璃透明度','玻璃模糊度','觀景窗樣式',
    '浮水印與機型','語言 (50種)','輕量模式 (順暢)','關於 Voidcam','匯入 LUT (.cube)','LUT 強度','高光壓制','銳利度','自動 HDR HD+','色調調整',
    '曝光 (EV)','對比度','飽和度','色溫','色調','暗角','底片顆粒','變焦順滑度','最大變焦','變焦速度',
    '新增變焦','套用','相簿','返回相機','全部','相片','影片','我的最愛','刪除','取消',
    '分享','儲存副本','匯入 .xml','XML 強度','關閉 XML','關閉 LUT 與 XML','尚無已存 XML','目前疊加','已儲存','紫色','粉色'
  ],
  ar: [
    'كاميرا','LUT','تكبير','المظهر','XML (GCam)','حسناً','ابحث عن لغة...','إعادة ضبط','إعادة الكل','إعدادات الصورة',
    'إعدادات الفيديو','صورة حية 30fps','ملف LOG','الأداء','الأبعاد والنسبة','دقة الصورة','دقة الفيديو','معدل الإطارات','مانع الاهتزاز','الفلاش',
    'المؤقت','مدة الحركة','الشبكة','المستوى','صوت الغالق','زر الصوت للتصوير','لون السمة','شفافية الزجاج','ضبابية الزجاج','نمط العدسة',
    'العلامة المائية والجهاز','اللغة (50 لغة)','الوضع الخفيف (سلس)','حول Voidcam','استيراد LUT','شدة LUT','تقليل السطوع','الحدة','HDR HD+ تلقائي','تعديل الألوان',
    'التعريض (EV)','التباين','التشبع','الدفء','الصبغة','التعتيم','حبوب الفيلم','نعومة التكبير','أقصى تكبير','سرعة التكبير',
    'إضافة تكبير','تطبيق','المعرض','العودة للكاميرا','الكل','صور','فيديو','المفضلة','حذف','إلغاء',
    'مشاركة','حفظ نسخة','استيراد .xml','قوة XML','إيقاف XML','إيقاف LUT و XML','لا توجد ملفات XML','الطبقات النشطة','تم الحفظ','بنفسجي','وردي'
  ],
  es: [
    'Cámara','LUT','Zoom','Aspecto','XML (GCam)','Entendido','Buscar idioma...','Restablecer','Rest. todo','Controles Foto',
    'Controles Vídeo','Foto Live 30fps','Perfil LOG','Rendimiento','Proporción','Resolución Foto','Resolución Vídeo','FPS Vídeo','Estabilizador','Flash',
    'Temporizador','Duración Live','Cuadrícula','Nivel','Sonido obturador','Botón volumen foto','Tema de color','Transparencia cristal','Desenfoque cristal','Estilo visor',
    'Marca de agua','Idioma (50 idiomas)','Modo ligero (Fluido)','Acerca de Voidcam','Importar LUT','Intensidad LUT','Reducir brillo','Nitidez','HDR HD+ Auto','Ajustes tono',
    'Exposición (EV)','Contraste','Saturación','Calidez','Tinte','Viñeta','Grano','Suavidad zoom','Zoom máx.','Velocidad zoom',
    'Añadir zoom','Aplicar','Galería','Volver a cámara','Todo','Fotos','Vídeos','Favoritos','Eliminar','Cancelar',
    'Compartir','Guardar copia','Importar .xml','Fuerza XML','Apagar XML','Apagar LUT y XML','Sin XML guardado','Capas activas','Guardado','Morado','Rosa'
  ],
  fr: [
    'Caméra','LUT','Zoom','Apparence','XML (GCam)','Compris','Rechercher langue...','Réinit.','Tout réinit.','Réglages Photo',
    'Réglages Vidéo','Photo Live 30fps','Profil LOG','Performance','Format','Résolution Photo','Résolution Vidéo','IPS Vidéo','Stabilisateur','Flash',
    'Minuteur','Durée Live','Grille','Niveau','Son déclencheur','Bouton volume photo','Thème couleur','Transparence verre','Flou verre','Style viseur',
    'Filigrane','Langue (50 langues)','Mode léger (Fluide)','À propos','Importer LUT','Intensité LUT','Réduire éclats','Netteté','HDR HD+ Auto','Réglages ton',
    'Exposition (EV)','Contraste','Saturation','Chaleur','Teinte','Vignette','Grain film','Fluidité zoom','Zoom max','Vitesse zoom',
    'Ajouter zoom','Appliquer','Galerie','Retour caméra','Tout','Photos','Vidéos','Favoris','Supprimer','Annuler',
    'Partager','Enregistrer copie','Importer .xml','Force XML','Désact. XML','Désact. LUT & XML','Aucun XML enregistré','Couches actives','Enregistré','Violet','Rose'
  ],
  de: [
    'Kamera','LUT','Zoom','Optik','XML (GCam)','Verstanden','Sprache suchen...','Reset','Alles reset','Foto-Steuerung',
    'Video-Steuerung','Live Foto 30fps','LOG-Profil','Leistung','Seitenverhältnis','Fotoauflösung','Videoauflösung','Bildrate','Stabilisator','Blitz',
    'Timer','Live-Dauer','Raster','Wasserwaage','Auslöseton','Lautstärke-Auslöser','Farbthema','Glas-Transparenz','Glas-Unschärfe','Sucher-Stil',
    'Wasserzeichen','Sprache (50)','Leicht-Modus (Flüssig)','Über Voidcam','LUT importieren','LUT-Stärke','Licht-Dämpfung','Schärfe','Auto HDR HD+','Tonwerte',
    'Belichtung (EV)','Kontrast','Sättigung','Wärme','Tönung','Vignette','Filmkorn','Zoom-Glättung','Max. Zoom','Zoom-Tempo',
    'Zoom hinzu','Anwenden','Galerie','Zur Kamera','Alle','Fotos','Videos','Favoriten','Löschen','Abbrechen',
    'Teilen','Kopie speichern','.xml laden','XML-Stärke','XML aus','LUT & XML aus','Kein XML gespeichert','Aktive Ebenen','Gespeichert','Lila','Pink'
  ],
  it: [
    'Foto','LUT','Zoom','Aspetto','XML (GCam)','Ho capito','Cerca lingua...','Ripristina','Reset tutto','Controlli Foto',
    'Controlli Video','Foto Live 30fps','Profilo LOG','Prestazioni','Proporzioni','Risoluzione Foto','Risoluzione Video','FPS Video','Stabilizzatore','Flash',
    'Timer','Durata Live','Griglia','Livella','Suono scatto','Tasto volume foto','Colore tema','Trasparenza vetro','Sfocatura vetro','Stile mirino',
    'Filigrana','Lingua (50 lingue)','Modalità leggera','Info Voidcam','Importa LUT','Intensità LUT','Riduci luci','Nitidezza','HDR HD+ Auto','Regola toni',
    'Esposizione (EV)','Contrasto','Saturazione','Calore','Tinta','Vignetta','Grana film','Fluidità zoom','Zoom max','Velocità zoom',
    'Aggiungi zoom','Applica','Galleria','Torna camera','Tutto','Foto','Video','Preferiti','Elimina','Annulla',
    'Condividi','Salva copia','Importa .xml','Forza XML','Disattiva XML','Disattiva LUT/XML','Nessun XML salvato','Livelli attivi','Salvato','Viola','Rosa'
  ],
  pt: [
    'Câmera','LUT','Zoom','Aparência','XML (GCam)','Entendi','Buscar idioma...','Reset','Reset tudo','Controles Foto',
    'Controles Vídeo','Foto Live 30fps','Perfil LOG','Desempenho','Proporção','Resolução Foto','Resolução Vídeo','FPS Vídeo','Estabilizador','Flash',
    'Timer','Duração Live','Grade','Nível','Som obturador','Botão volume foto','Cor do tema','Transparência vidro','Desfoque vidro','Estilo visor',
    'Marca d\'água','Idioma (50 idiomas)','Modo leve (Fluido)','Sobre Voidcam','Importar LUT','Intensidade LUT','Reduzir brilho','Nitidez','HDR HD+ Auto','Ajuste de tom',
    'Exposição (EV)','Contraste','Saturação','Calor','Matiz','Vinheta','Grão filme','Suavidade zoom','Zoom máx.','Velocidade zoom',
    'Adicionar zoom','Aplicar','Galeria','Voltar câmera','Tudo','Fotos','Vídeos','Favoritos','Excluir','Cancelar',
    'Compartilhar','Salvar cópia','Importar .xml','Força XML','Desativar XML','Desativar LUT/XML','Nenhum XML salvo','Camadas ativas','Salvo','Roxo','Rosa'
  ],
  nl: [
    'Camera','LUT','Zoom','Weergave','XML (GCam)','Begrepen','Zoek taal...','Reset','Alles reset','Foto-instellingen',
    'Video-instellingen','Live Foto 30fps','LOG-profiel','Prestaties','Beeldverhouding','Fotoresolutie','Videoresolutie','Beeldsnelheid','Stabilisator','Flitser',
    'Timer','Live-duur','Raster','Waterpas','Sluitergeluid','Volume-sluiter','Themakleur','Glastransparantie','Glasvervaging','Zoekerstijl',
    'Watermerk','Taal (50 talen)','Lichte modus','Over Voidcam','LUT importeren','LUT-sterkte','Hooglicht dempen','Scherpte','Auto HDR HD+','Kleurtonen',
    'Belichting (EV)','Contrast','Verzadiging','Warmte','Tint','Vignet','Filmkorrel','Zoom souplesse','Max. zoom','Zoomsnelheid',
    'Zoom toevoegen','Toepassen','Galerij','Terug camera','Alles','Foto\'s','Video\'s','Favorieten','Verwijder','Annuleer',
    'Delen','Kopie opslaan','.xml laden','XML-sterkte','XML uit','LUT & XML uit','Geen XML opgeslagen','Actieve lagen','Opgeslagen','Paars','Roze'
  ],
  ru: [
    'Камера','LUT','Зум','Вид','XML (GCam)','Понятно','Поиск языка...','Сброс','Сбросить всё','Настр. фото',
    'Настр. видео','Живое фото 30fps','Профиль LOG','Скорость','Формат кадра','Разр. фото','Разр. видео','Частота кадров','Стабилизатор','Вспышка',
    'Таймер','Длина Live','Сетка','Уровень','Звук затвора','Громкость = затвор','Цвет темы','Прозрачность','Размытие стекла','Видоискатель',
    'Водяной знак','Язык (50 языков)','Лёгкий режим','О Voidcam','Импорт LUT','Сила LUT','Снижение бликов','Резкость','Авто HDR HD+','Настройка тона',
    'Экспозиция (EV)','Контраст','Насыщенность','Теплота','Оттенок','Виньетка','Зерно плёнки','Плавность зума','Макс. зум','Скорость зума',
    'Добавить зум','Применить','Галерея','К камере','Все','Фото','Видео','Избранное','Удалить','Отмена',
    'Поделиться','Сохранить копию','Импорт .xml','Сила XML','Выкл XML','Выкл LUT и XML','Нет сохр. XML','Активные слои','Сохранено','Фиолетовый','Розовый'
  ],
  uk: [
    'Камера','LUT','Зум','Вигляд','XML (GCam)','Зрозуміло','Пошук мови...','Скид','Скинути все','Налашт. фото',
    'Налашт. відео','Живе фото 30fps','Профіль LOG','Швидкість','Пропорції','Роздільн. фото','Роздільн. відео','Частота кадрів','Стабілізатор','Спалах',
    'Таймер','Тривалість Live','Сітка','Рівень','Звук затвора','Гучність = фото','Колір теми','Прозорість скла','Розмиття скла','Видошукач',
    'Водяний знак','Мова (50 мов)','Легкий режим','Про Voidcam','Імпорт LUT','Сила LUT','Зниження відбл.','Різкість','Авто HDR HD+','Налашт. тону',
    'Експозиція (EV)','Контраст','Насиченість','Теплота','Відтінок','Віньєтка','Зерно плівки','Плавність зуму','Макс. зум','Швидкість зуму',
    'Додати зум','Застосувати','Галерея','До камери','Усе','Фото','Відео','Вибране','Видалити','Скасувати',
    'Поділитися','Зберегти копію','Імпорт .xml','Сила XML','Вимк XML','Вимк LUT і XML','Немає XML','Активні шари','Збережено','Фіолетовий','Рожевий'
  ],
  tr: [
    'Kamera','LUT','Zoom','Görünüm','XML (GCam)','Anladım','Dil ara...','Sıfırla','Tümünü sıfırla','Fotoğraf Ayarı',
    'Video Ayarı','Canlı Foto 30fps','LOG Profili','Performans','En-Boy Oranı','Foto Çözünürlüğü','Video Çözünürlüğü','Kare Hızı','Sabitleyici','Flaş',
    'Zamanlayıcı','Canlı Süre','Izgara','Terazi','Deklanşör Sesi','Ses Tuşu Çekim','Tema Rengi','Cam Saydamlığı','Cam Bulanıklığı','Vizör Stili',
    'Filigran ve Cihaz','Dil (50 dil)','Hafif Mod (Akıcı)','Voidcam Hakkında','LUT İçe Aktar','LUT Yoğunluğu','Parlaklık Kıs','Keskinlik','Oto HDR HD+','Ton Ayarı',
    'Pozlama (EV)','Kontrast','Doygunluk','Sıcaklık','Ton','Vinyet','Film Greni','Zoom Akıcılığı','Maks. Zoom','Zoom Hızı',
    'Zoom Ekle','Uygula','Galeri','Kameraya Dön','Tümü','Fotoğraf','Video','Favoriler','Sil','İptal',
    'Paylaş','Kopya Kaydet','.xml Yükle','XML Gücü','XML Kapat','LUT ve XML Kapat','Kayıtlı XML yok','Aktif Katmanlar','Kaydedildi','Mor','Pembe'
  ],
  th: [
    'กล้อง','LUT','ซูม','แสดงผล','XML (GCam)','เข้าใจแล้ว','ค้นหาภาษา...','รีเซ็ต','รีเซ็ตทั้งหมด','ตั้งค่าภาพ',
    'ตั้งค่าวิดีโอ','ภาพสด 30fps','โปรไฟล์ LOG','ประสิทธิภาพ','สัดส่วนภาพ','ความละเอียดภาพ','ความละเอียดวิดีโอ','เฟรมเรต','กันสั่นวิดีโอ','แฟลช',
    'ตั้งเวลา','ความยาว Live','ตาราง','ระดับน้ำ','เสียงชัตเตอร์','ปุ่มเสียงถ่ายภาพ','สีธีม','ความใสกระจก','ความเบลอกระจก','สไตล์ช่องมอง',
    'ลายน้ำและรุ่นเครื่อง','ภาษา (50 ภาษา)','โหมดเบา (ลื่น)','เกี่ยวกับ Voidcam','นำเข้า LUT','ความเข้ม LUT','ลดแสงจ้า','ความคมชัด','HDR HD+ อัตโนมัติ','ปรับโทนสี',
    'ค่าแสง (EV)','คอนทราสต์','ความอิ่มสี','โทนอุ่น','ทินต์','ขอบมืด','เกรนฟิล์ม','ความนุ่มซูม','ซูมสูงสุด','ความเร็วซูม',
    'เพิ่มซูม','ใช้งาน','แกลเลอรี','กลับไปกล้อง','ทั้งหมด','รูปภาพ','วิดีโอ','รายการโปรด','ลบ','ยกเลิก',
    'แชร์','บันทึกสำเนา','นำเข้า .xml','ความแรง XML','ปิด XML','ปิด LUT & XML','ไม่มี XML ที่บันทึก','สถานะเลเยอร์','บันทึกแล้ว','ม่วง','ชมพู'
  ],
  vi: [
    'Máy ảnh','LUT','Thu phóng','Giao diện','XML (GCam)','Đã hiểu','Tìm ngôn ngữ...','Đặt lại','Đặt lại hết','Điều khiển Ảnh',
    'Điều khiển Video','Ảnh Live 30fps','Hồ sơ LOG','Hiệu năng','Tỷ lệ khung','Độ phân giải Ảnh','Độ phân giải Video','Tốc độ khung','Chống rung','Đèn Flash',
    'Hẹn giờ','Thời lượng Live','Lưới','Cân bằng','Âm chụp','Nút âm lượng chụp','Màu chủ đề','Độ trong kính','Độ mờ kính','Kiểu kính ngắm',
    'Dấu mờ & Thiết bị','Ngôn ngữ (50)','Chế độ nhẹ (Mượt)','Về Voidcam','Nhập LUT','Cường độ LUT','Giảm chói sáng','Độ sắc nét','HDR HD+ Tự động','Chỉnh tông',
    'Phơi sáng (EV)','Tương phản','Bão hòa','Độ ấm','Sắc độ','Viền tối','Hạt phim','Độ mượt zoom','Zoom tối đa','Tốc độ zoom',
    'Thêm zoom','Áp dụng','Thư viện','Về máy ảnh','Tất cả','Ảnh','Video','Yêu thích','Xóa','Hủy',
    'Chia sẻ','Lưu bản sao','Nhập .xml','Cường độ XML','Tắt XML','Tắt LUT & XML','Chưa có XML','Lớp đang bật','Đã lưu','Tím','Hồng'
  ],
  tl: [
    'Kamera','LUT','Zoom','Hitsura','XML (GCam)','Naintindihan','Maghanap ng wika...','I-reset','I-reset Lahat','Kontrol ng Larawan',
    'Kontrol ng Video','Live Photo 30fps','LOG Profile','Bilis','Aspect Ratio','Resolusyon Larawan','Resolusyon Video','Frame Rate','Stabilizer','Flash',
    'Timer','Tagal ng Live','Grid','Level','Tunog ng Shutter','Volume Shutter','Kulay ng Tema','Linaw ng Salamin','Labo ng Salamin','Istilo ng Viewfinder',
    'Watermark & Device','Wika (50 Wika)','Lite Mode (Mabilis)','Tungkol sa Voidcam','Mag-import LUT','Lakas ng LUT','Bawas Silaw','Linaw','Auto HDR HD+','Ayos ng Kulay',
    'Exposure (EV)','Contrast','Saturation','Init','Tint','Vignette','Film Grain','Kinis ng Zoom','Max Zoom','Bilis ng Zoom',
    'Dagdag Zoom','Ilapat','Gallery','Balik Kamera','Lahat','Larawan','Video','Paborito','Burahin','Kanselahin',
    'Ibahagi','I-save Kopya','Mag-import .xml','Lakas XML','Patay XML','Patay LUT at XML','Walang XML','Aktibong Layer','Na-save','Lila','Rosas'
  ],
  hi: [
    'कैमरा','LUT','ज़ूम','दिखावट','XML (GCam)','समझ गया','भाषा खोजें...','रीसेट','सब रीसेट','फ़ोटो कंट्रोल',
    'वीडियो कंट्रोल','लाइव फ़ोटो 30fps','LOG प्रोफ़ाइल','परफ़ॉर्मेंस','अनुपात','फ़ोटो रिज़ॉल्यूशन','वीडियो रिज़ॉल्यूशन','फ़्रेम रेट','स्टेबलाइज़र','फ़्लैश',
    'टाइमर','लाइव अवधि','ग्रिड','लेवल','शटर आवाज़','वॉल्यूम शटर','थीम रंग','ग्लास पारदर्शिता','ग्लास ब्लर','व्यूफ़ाइंडर',
    'वॉटरमार्क','भाषा (50 भाषाएँ)','लाइट मोड (स्मूथ)','Voidcam जानकारी','LUT जोड़ें','LUT तीव्रता','चमक कम करें','शार्पनेस','ऑटो HDR HD+','टोन सेटिंग',
    'एक्सपोज़र (EV)','कॉन्ट्रास्ट','सैचुरेशन','वॉर्मथ','टिंट','विग्नेट','फ़िल्म ग्रेन','ज़ूम स्मूदनेस','अधिकतम ज़ूम','ज़ूम स्पीड',
    'ज़ूम जोड़ें','लागू करें','गैलरी','कैमरे पर जाएँ','सभी','फ़ोटो','वीडियो','पसंदीदा','हटाएँ','रद्द करें',
    'शेयर','कॉपी सहेजें','.xml जोड़ें','XML शक्ति','XML बंद','LUT व XML बंद','कोई XML नहीं','सक्रिय परतें','सहेजा गया','बैंगनी','गुलाबी'
  ],
  bn: [
    'ক্যামেরা','LUT','জুম','প্রদর্শন','XML (GCam)','বুঝেছি','ভাষা খুঁজুন...','রিসেট','সব রিসেট','ছবি নিয়ন্ত্রণ',
    'ভিডিও নিয়ন্ত্রণ','লাইভ ফটো 30fps','LOG প্রোফাইল','পারফরম্যান্স','অনুপাত','ছবির রেজোলিউশন','ভিডিও রেজোলিউশন','ফ্রেম রেট','স্ট্যাবিলাইজার','ফ্ল্যাশ',
    'টাইমার','লাইভ সময়','গ্রিড','লেভেল','শাটার শব্দ','ভলিউম শাটার','থিম রং','গ্লাস স্বচ্ছতা','গ্লাস ব্লার','ভিউফাইন্ডার',
    'ওয়াটারমার্ক','ভাষা (৫০টি)','লাইট মোড (স্মুথ)','সম্পর্কে','LUT আমদানি','LUT মাত্রা','আলো কমানো','শার্পনেস','অটো HDR HD+','টোন সমন্বয়',
    'এক্সপোজার','কনট্রাস্ট','স্যাচুরেশন','উষ্ণতা','টিন্ট','ভিনিয়েট','ফিল্ম গ্রেইন','জুম মসৃণতা','সর্বোচ্চ জুম','জুম গতি',
    'জুম যোগ','প্রয়োগ','গ্যালারি','ক্যামেরায় ফিরুন','সব','ছবি','ভিডিও','প্রিয়','মুছুন','বাতিল',
    'শেয়ার','কপি সেভ','.xml আমদানি','XML শক্তি','XML বন্ধ','LUT ও XML বন্ধ','কোনো XML নেই','সক্রিয় স্তর','সংরক্ষিত','বেগুনি','গোলাপি'
  ],
  ur: [
    'کیمرہ','LUT','زوم','ظاہری شکل','XML (GCam)','سمجھ گیا','زبان تلاش کریں...','ری سیٹ','سب ری سیٹ','تصویر ترتیبات',
    'ویڈیو ترتیبات','لائیو فوٹو 30fps','LOG پروفائل','کارکردگی','تناسب','تصویر ریزولیوشن','ویڈیو ریزولیوشن','فریم ریٹ','اسٹیبلائزر','فلیش',
    'ٹائمر','لائیو دورانیہ','گرڈ','لیول','شٹر آواز','والیوم شٹر','تھیم رنگ','شیشہ شفافیت','شیشہ دھندلا پن','ویو فائنڈر',
    'واٹر مارک','زبان (50 زبانیں)','لائٹ موڈ (تیز)','تعارف','LUT شامل کریں','LUT شدت','روشنی کم کریں','تیزی','آٹو HDR HD+','رنگ ترتیبات',
    'ایکسپوژر','کنٹراسٹ','سیچوریشن','گرمائش','ٹنٹ','ونیٹ','فلم گرین','زوم نرمی','زیادہ سے زیادہ زوم','زوم رفتار',
    'زوم شامل','لاگو کریں','گیلری','کیمرے پر واپس','سب','تصاویر','ویڈیوز','پسندیدہ','حذف','منسوخ',
    'شیئر','کاپی محفوظ','.xml شامل کریں','XML قوت','XML بند','LUT و XML بند','کوئی XML نہیں','فعال پرتیں','محفوظ ہوگیا','جامنی','گلابی'
  ],
  fa: [
    'دوربین','LUT','زوم','ظاهر','XML (GCam)','متوجه شدم','جستجوی زبان...','بازنشانی','بازنشانی همه','تنظیمات عکس',
    'تنظیمات ویدیو','عکس زنده 30fps','پروفایل LOG','عملکرد','نسبت تصویر','وضوح عکس','وضوح ویدیو','نرخ فریم','لرزشگیر','فلش',
    'تایمر','مدت زنده','شبکه','تراز','صدای شاتر','دکمه صدا شاتر','رنگ تم','شفافیت شیشه','تاری شیشه','نمایاب',
    'واترمارک','زبان (50 زبان)','حالت سبک (روان)','درباره Voidcam','ورود LUT','شدت LUT','کاهش نور زیاد','وضوح','HDR HD+ خودکار','تنظیم رنگ',
    'نوردهی','کنتراست','اشباع','گرمی','تینت','وینیه‌ت','دانه فیلم','نرمی زوم','حداکثر زوم','سرعت زوم',
    'افزودن زوم','اعمال','گالری','بازگشت','همه','عکس‌ها','ویدیوها','علاقه‌مندی','حذف','لغو',
    'اشتراک','ذخیره کپی','ورود .xml','قدرت XML','خاموش XML','خاموش LUT و XML','XML ذخیره نشده','لایه‌های فعال','ذخیره شد','بنفش','صورتی'
  ],
  he: [
    'מצלמה','LUT','זום','תצוגה','XML (GCam)','הבנתי','חפש שפה...','איפוס','אפס הכל','הגדרות תמונה',
    'הגדרות וידאו','תמונה חיה 30fps','פרופיל LOG','ביצועים','יחס מסך','רזולוציית תמונה','רזולוציית וידאו','קצב פריימים','מייצב','פלאש',
    'טיימר','משך חי','רשת','פלס','צליל צמצם','כפתור ווליום לצילום','צבע ערכה','שקיפות זכוכית','טשטוש זכוכית','עינית',
    'סימן מים','שפה (50 שפות)','מצב קל (חלק)','אודות','יבוא LUT','עוצמת LUT','הפחתת סנוור','חדות','HDR HD+ אוטומטי','כוונון גוון',
    'חשיפה','ניגודיות','רוויה','חום','גוון','ויגנט','גרעין פילם','חלקות זום','זום מקסימלי','מהירות זום',
    'הוסף זום','החל','גלריה','חזרה למצלמה','הכל','תמונות','וידאו','מועדפים','מחק','ביטול',
    'שתף','שמור עותק','יבוא .xml','עוצמת XML','כבה XML','כבה LUT ו-XML','אין XML שמור','שכבות פעילות','נשמר','סגול','ורוד'
  ],
  pl: [
    'Aparat','LUT','Zoom','Wygląd','XML (GCam)','Rozumiem','Szukaj języka...','Reset','Resetuj wszystko','Opcje zdjęcia',
    'Opcje wideo','Live Photo 30fps','Profil LOG','Wydajność','Proporcje','Rozdzielczość foto','Rozdzielczość wideo','Klatki/s','Stabilizator','Lampa',
    'Timer','Czas Live','Siatka','Poziomica','Dźwięk migawki','Głośność = zdjęcie','Motyw','Przeźr. szkła','Rozmycie szkła','Styl wizjera',
    'Znak wodny','Język (50)','Tryb lekki (Płynny)','O Voidcam','Importuj LUT','Siła LUT','Redukcja świateł','Ostrość','Auto HDR HD+','Korekta tonów',
    'Ekspozycja (EV)','Kontrast','Nasycenie','Ciepło','Odcień','Winieta','Ziarno filmu','Płynność zoom','Maks. zoom','Prędkość zoom',
    'Dodaj zoom','Zastosuj','Galeria','Do aparatu','Wszystko','Zdjęcia','Wideo','Ulubione','Usuń','Anuluj',
    'Udostępnij','Zapisz kopię','Importuj .xml','Siła XML','Wył. XML','Wył. LUT i XML','Brak zapisanych XML','Aktywne warstwy','Zapisano','Fiolet','Różowy'
  ],
  sv: [
    'Kamera','LUT','Zoom','Utseende','XML (GCam)','Förstått','Sök språk...','Återställ','Återställ allt','Fotoinställningar',
    'Videoinställningar','Live Foto 30fps','LOG-profil','Prestanda','Bildformat','Fotoupplösning','Videoupplösning','Bildfrekvens','Stabilisator','Blixt',
    'Timer','Live-längd','Rutnät','Vattenpass','Slutarljud','Volymknapp foto','Tema','Glasgenomskinl.','Glasoskärpa','Sökare',
    'Vattenstämpel','Språk (50)','Lättläge (Smidig)','Om Voidcam','Importera LUT','LUT-styrka','Dämpa ljus','Skärpa','Auto HDR HD+','Tonjustering',
    'Exponering','Kontrast','Mättnad','Värme','Ton','Vinjett','Filmkorn','Zoommjukhet','Max zoom','Zoomhastighet',
    'Lägg till zoom','Verkställ','Galleri','Till kamera','Alla','Foton','Videor','Favoriter','Radera','Avbryt',
    'Dela','Spara kopia','Importera .xml','XML-styrka','Stäng av XML','Stäng LUT & XML','Ingen XML sparad','Aktiva lager','Sparat','Lila','Rosa'
  ],
  no: [
    'Kamera','LUT','Zoom','Utseende','XML (GCam)','Forstått','Søk språk...','Nullstill','Nullstill alt','Fotoinnstillinger',
    'Videoinnstillinger','Live Foto 30fps','LOG-profil','Ytelse','Sideforhold','Fotooppløsning','Videooppløsning','Bildefrekvens','Stabilisator','Blits',
    'Tidsur','Live-lengde','Rutenett','Vater','Lukkerlyd','Volumknapp foto','Tema','Glassgjennoms.','Glassuskarphet','Søker',
    'Vannmerke','Språk (50)','Lettmodus','Om Voidcam','Importer LUT','LUT-styrke','Demp lys','Skarphet','Auto HDR HD+','Tonejustering',
    'Eksponering','Kontrast','Metning','Varme','Fargetone','Vignett','Filmkorn','Zoommykhet','Maks zoom','Zoomfart',
    'Legg til zoom','Bruk','Galleri','Til kamera','Alle','Bilder','Videoer','Favoritter','Slett','Avbryt',
    'Del','Lagre kopi','Importer .xml','XML-styrke','Slå av XML','Slå av LUT/XML','Ingen XML lagret','Aktive lag','Lagret','Lilla','Rosa'
  ],
  da: [
    'Kamera','LUT','Zoom','Udseende','XML (GCam)','Forstået','Søg sprog...','Nulstil','Nulstil alt','Fotoindstillinger',
    'Videoindstillinger','Live Foto 30fps','LOG-profil','Ydeevne','Billedformat','Fotoopløsning','Videoopløsning','Billedrate','Stabilisator','Blitz',
    'Timer','Live-længde','Gitter','Vaterpas','Lukkerlyd','Lydknap foto','Tema','Glasgennems.','Glassløring','Søger',
    'Vandmærke','Sprog (50)','Let tilstand','Om Voidcam','Importer LUT','LUT-styrke','Dæmp lys','Skarphed','Auto HDR HD+','Tonejustering',
    'Eksponering','Kontrast','Mætning','Varme','Tone','Vignet','Filmkorn','Zoomblødhed','Maks zoom','Zoomhastighed',
    'Tilføj zoom','Anvend','Galleri','Til kamera','Alle','Fotos','Videoer','Favoritter','Slet','Annuller',
    'Del','Gem kopi','Importer .xml','XML-styrke','Sluk XML','Sluk LUT & XML','Ingen XML gemt','Aktive lag','Gemt','Lilla','Pink'
  ],
  fi: [
    'Kamera','LUT','Zoom','Ulkoasu','XML (GCam)','Selvä','Etsi kieltä...','Nollaa','Nollaa kaikki','Kuva-asetukset',
    'Videoasetukset','Live-kuva 30fps','LOG-profiili','Suorituskyky','Kuvasuhde','Kuvatarkkuus','Videotarkkuus','Kuvanopeus','Kuvanvakaaja','Salama',
    'Ajastin','Live-kesto','Ruudukko','Vatupassi','Suljinääni','Ääninappi kuva','Teema','Lasin läpinäk.','Lasin sumeus','Etsin',
    'Vesileima','Kieli (50)','Kevyt tila','Tietoa','Tuo LUT','LUT-voimakkuus','Himmennä valo','Terävyys','Auto HDR HD+','Sävyt',
    'Valotus','Kontrasti','Värikylläisyys','Lämpö','Sävy','Vinjetti','Filmirakeisuus','Zoomin pehmeys','Maks. zoom','Zoomin nopeus',
    'Lisää zoom','Käytä','Galleria','Kameraan','Kaikki','Kuvat','Videot','Suosikit','Poista','Peruuta',
    'Jaa','Tallenna kopio','Tuo .xml','XML-teho','XML pois','LUT & XML pois','Ei XML-tiedostoja','Aktiiviset tasot','Tallennettu','Violetti','Pinkki'
  ],
  el: [
    'Κάμερα','LUT','Ζουμ','Εμφάνιση','XML (GCam)','Κατάλαβα','Αναζήτηση...','Επαναφ.','Επαναφ. όλων','Ρυθμ. φωτό',
    'Ρυθμ. βίντεο','Live Photo 30fps','Προφίλ LOG','Απόδοση','Αναλογία','Ανάλυση φωτό','Ανάλυση βίντεο','Καρέ/δ','Σταθεροπ.','Φλας',
    'Χρονόμετρο','Διάρκεια Live','Πλέγμα','Αλφάδι','Ήχος κλείστρου','Ένταση = φωτό','Θέμα','Διαφάνεια γυαλ.','Θόλωμα γυαλ.','Σκόπευτρο',
    'Υδατογράφημα','Γλώσσα (50)','Ελαφριά λειτ.','Σχετικά','Εισαγωγή LUT','Ένταση LUT','Μείωση λάμψης','Ευκρίνεια','Auto HDR HD+','Τόνοι',
    'Έκθεση','Αντίθεση','Κορεσμός','Θερμότητα','Απόχρωση','Βινιέτα','Κόκκος φιλμ','Ομαλό ζουμ','Μέγ. ζουμ','Ταχ. ζουμ',
    'Προσθ. ζουμ','Εφαρμογή','Συλλογή','Στην κάμερα','Όλα','Φωτό','Βίντεο','Αγαπημένα','Διαγραφή','Ακύρωση',
    'Κοινοποίηση','Αποθ. αντιγρ.','Εισαγ. .xml','Ένταση XML','XML εκτός','LUT & XML εκτός','Χωρίς XML','Ενεργά στρώματα','Αποθηκεύτηκε','Μωβ','Ροζ'
  ],
  ro: [
    'Cameră','LUT','Zoom','Aspect','XML (GCam)','Am înțeles','Caută limba...','Reset','Resetează tot','Setări Foto',
    'Setări Video','Foto Live 30fps','Profil LOG','Performanță','Raport','Rezoluție Foto','Rezoluție Video','Cadre/s','Stabilizator','Bliț',
    'Cronometru','Durată Live','Grilă','Nivel','Sunet declanș.','Volum = foto','Culoare temă','Transparență','Estompare sticlă','Vizor',
    'Filigran','Limbă (50)','Mod ușor (Rapid)','Despre Voidcam','Importă LUT','Intensitate LUT','Redu luminile','Claritate','Auto HDR HD+','Tonuri',
    'Expunere','Contrast','Saturație','Căldură','Nuanță','Vinietă','Granulație','Finețe zoom','Zoom max','Viteză zoom',
    'Adaugă zoom','Aplică','Galerie','La cameră','Toate','Foto','Video','Favorite','Șterge','Anulează',
    'Distribuie','Salvează copie','Importă .xml','Putere XML','Oprește XML','Oprește LUT/XML','Niciun XML salvat','Straturi active','Salvat','Mov','Roz'
  ],
  hu: [
    'Kamera','LUT','Zoom','Megjelenés','XML (GCam)','Értettem','Nyelv keresése...','Alap','Mind alapra','Fotó opciók',
    'Videó opciók','Élő Fotó 30fps','LOG profil','Teljesítmény','Képarány','Fotó felbontás','Videó felbontás','Képfrissítés','Stabilizátor','Vaku',
    'Időzítő','Élő hossz','Rács','Vízszintező','Zárhang','Hangerő exponáló','Téma színe','Üveg átlátszóság','Üveg elmosás','Kereső',
    'Vízjel','Nyelv (50)','Könnyű mód','Névjegy','LUT import','LUT erősség','Fény tompítás','Élesség','Auto HDR HD+','Tónusok',
    'Expozíció','Kontraszt','Telítettség','Melegség','Árnyalat','Vinyetta','Filmszemcse','Zoom lágyság','Max zoom','Zoom sebesség',
    'Zoom hozzáad','Alkalmaz','Galéria','Kamerához','Mind','Fotók','Videók','Kedvencek','Törlés','Mégse',
    'Megosztás','Másolat mentés','.xml import','XML erő','XML ki','LUT és XML ki','Nincs mentett XML','Aktív rétegek','Mentve','Lila','Rózsaszín'
  ],
  cs: [
    'Fotoaparát','LUT','Zoom','Vzhled','XML (GCam)','Rozumím','Hledat jazyk...','Reset','Resetovat vše','Nast. fotky',
    'Nast. videa','Živá fotka 30fps','Profil LOG','Výkon','Poměr stran','Rozlišení foto','Rozlišení video','Snímky/s','Stabilizátor','Blesk',
    'Časovač','Délka Live','Mřížka','Vodováha','Zvuk spouště','Hlasitost = foto','Barva motivu','Průhlednost skla','Rozmazání skla','Hledáček',
    'Vodoznak','Jazyk (50)','Lehký režim','O Voidcam','Import LUT','Síla LUT','Tlumení světel','Ostrost','Auto HDR HD+','Tóny',
    'Expozice','Kontrast','Sytost','Teplota','Odstín','Viněta','Filmové zrno','Plynulost zoomu','Max zoom','Rychlost zoomu',
    'Přidat zoom','Použít','Galerie','Ke kameře','Vše','Fotky','Videa','Oblíbené','Smazat','Zrušit',
    'Sdílet','Uložit kopii','Import .xml','Síla XML','Vypnout XML','Vypnout LUT/XML','Žádné XML','Aktivní vrstvy','Uloženo','Fialová','Růžová'
  ],
  sk: [
    'Fotoaparát','LUT','Zoom','Vzhľad','XML (GCam)','Rozumiem','Hľadať jazyk...','Reset','Resetovať vše','Nast. fotky',
    'Nast. videa','Živá fotka 30fps','Profil LOG','Výkon','Pomer strán','Rozlíšenie foto','Rozlíšenie video','Snímky/s','Stabilizátor','Blesk',
    'Časovač','Dĺžka Live','Mriežka','Vodováha','Zvuk spúšte','Hlasitosť = foto','Farba témy','Priehľadnosť skla','Rozmazanie skla','Hľadáčik',
    'Vodotlač','Jazyk (50)','Ľahký režim','O Voidcam','Import LUT','Sila LUT','Tlmenie svetiel','Ostrosť','Auto HDR HD+','Tóny',
    'Expozícia','Kontrast','Sýtosť','Teplota','Odtieň','Vinetácia','Filmové zrno','Plynulosť zoomu','Max zoom','Rýchlosť zoomu',
    'Pridať zoom','Použiť','Galéria','Ku kamere','Všetko','Fotky','Videá','Obľúbené','Zmazať','Zrušiť',
    'Zdieľať','Uložiť kópiu','Import .xml','Sila XML','Vypnúť XML','Vypnúť LUT/XML','Žiadne XML','Aktívne vrstvy','Uložené','Fialová','Ružová'
  ],
  bg: [
    'Камера','LUT','Зум','Вид','XML (GCam)','Разбрах','Търси език...','Нулир.','Нулирай всичко','Настр. снимка',
    'Настр. видео','Жива снимка 30fps','Профил LOG','Производителност','Съотношение','Резолюция фото','Резолюция видео','Кадри/с','Стабилизатор','Светкавица',
    'Таймер','Дължина Live','Мрежа','Нивелир','Звук затвор','Сила = снимка','Тема','Прозрачност','Размазване','Визьор',
    'Воден знак','Език (50)','Лек режим','За Voidcam','Импорт LUT','Сила LUT','Намали блясък','Острота','Авто HDR HD+','Тонове',
    'Експозиция','Контраст','Наситеност','Топлина','Нюанс','Винетка','Зърно','Плавен зум','Макс зум','Скорост зум',
    'Добави зум','Приложи','Галерия','Към камера','Всички','Снимки','Видеа','Любими','Изтрий','Отказ',
    'Сподели','Запази копие','Импорт .xml','Сила XML','Изкл. XML','Изкл. LUT и XML','Няма XML','Активни слоеве','Запазено','Лилаво','Розово'
  ],
  hr: [
    'Kamera','LUT','Zoom','Izgled','XML (GCam)','Razumijem','Traži jezik...','Reset','Resetiraj sve','Postavke foto',
    'Postavke video','Live Foto 30fps','LOG profil','Performanse','Omjer','Rezolucija foto','Rezolucija video','FPS','Stabilizator','Bljeskalica',
    'Timer','Trajanje Live','Mreža','Libela','Zvuk okidača','Tipka zvuka = foto','Boja teme','Prozirnost stakla','Zamućenje stakla','Tražilo',
    'Vodeni žig','Jezik (50)','Lagani mod','O Voidcam','Uvezi LUT','Snaga LUT','Smanji odsjaj','Oštrina','Auto HDR HD+','Tonovi',
    'Ekspozicija','Kontrast','Zasićenje','Toplina','Nijansa','Vinjeta','Zrno filma','Glatkoća zooma','Max zoom','Brzina zooma',
    'Dodaj zoom','Primijeni','Galerija','Na kameru','Sve','Fotke','Videi','Favoriti','Obriši','Odustani',
    'Podijeli','Spremi kopiju','Uvezi .xml','Snaga XML','Ugasi XML','Ugasi LUT i XML','Nema XML-a','Aktivni slojevi','Spremljeno','Ljubičasta','Roza'
  ],
  sr: [
    'Камера','LUT','Зум','Изглед','XML (GCam)','Разумем','Тражи језик...','Ресет','Ресетуј све','Подеш. фото',
    'Подеш. видео','Жива слика 30fps','LOG профил','Перформансе','Однос','Резолуција фото','Резолуција видео','ФПС','Стабилизатор','Блиц',
    'Тајмер','Трајање Live','Мрежа','Либела','Звук окидача','Звук = слика','Боја теме','Провидност','Замућење','Тражило',
    'Водени жиг','Језик (50)','Лагани режим','О Voidcam','Увези LUT','Јачина LUT','Смањи одсјај','Оштрина','Ауто HDR HD+','Тонови',
    'Експозиција','Контраст','Засићење','Топлина','Нијанса','Вињета','Зрно филма','Глаткоћа зума','Макс зум','Брзина зума',
    'Додај зум','Примени','Галерија','На камеру','Све','Слике','Видео','Омиљено','Обриши','Откажи',
    'Подели','Сачувај копију','Увези .xml','Јачина XML','Искљ. XML','Искљ. LUT и XML','Нема XML','Активни слојеви','Сачувано','Љубичаста','Розе'
  ],
  ca: [
    'Càmera','LUT','Zoom','Aspecte','XML (GCam)','Entès','Cerca idioma...','Rest.','Restablir tot','Opcions Foto',
    'Opcions Vídeo','Foto Live 30fps','Perfil LOG','Rendiment','Proporció','Resolució Foto','Resolució Vídeo','FPS','Estabilitzador','Flaix',
    'Temporitzador','Durada Live','Graella','Nivell','So dispar','Volum = foto','Color tema','Transp. vidre','Desenf. vidre','Visor',
    'Marca d\'aigua','Idioma (50)','Mode lleuger','Sobre Voidcam','Importa LUT','Intensitat LUT','Redueix lluors','Nitidesa','Auto HDR HD+','Tons',
    'Exposició','Contrast','Saturació','Calidesa','Matís','Vinyeta','Gra film','Suavitat zoom','Zoom màx.','Velocitat zoom',
    'Afegeix zoom','Aplica','Galeria','Torna càmera','Tot','Fotos','Vídeos','Preferits','Elimina','Cancel·la',
    'Comparteix','Desa còpia','Importa .xml','Força XML','Apaga XML','Apaga LUT i XML','Cap XML desat','Capes actives','Desat','Lila','Rosa'
  ],
  sw: [
    'Kamera','LUT','Zoom','Mwonekano','XML (GCam)','Nimeelewa','Tafuta lugha...','Weka upya','Weka upya yote','Mipangilio Picha',
    'Mipangilio Video','Picha Live 30fps','Wasifu LOG','Kasi','Uwiano','Ubora wa Picha','Ubora wa Video','FPS','Kiimarishaji','Mwanga',
    'Kipima muda','Muda Live','Gridi','Usawa','Sauti ya picha','Sauti = piga picha','Rangi ya mandhari','Uwazi wa kioo','Ukungu wa kioo','Mtindo',
    'Alama na Kifaa','Lugha (50)','Hali Nyepesi','Kuhusu Voidcam','Ingiza LUT','Nguvu ya LUT','Punguza mwanga','Ukali','Auto HDR HD+','Rangi',
    'Mwanga (EV)','Tofauti','Rangi kali','Joto','Tint','Vignette','Grain','Ulaini wa zoom','Zoom max','Kasi zoom',
    'Ongeza zoom','Tumia','Matunzio','Rudi kamera','Yote','Picha','Video','Pendwa','Futa','Ghairi',
    'Shiriki','Hifadhi nakala','Ingiza .xml','Nguvu XML','Zima XML','Zima LUT na XML','Hakuna XML','Tabaka active','Imehifadhiwa','Zambarau','Pink'
  ],
  af: [
    'Kamera','LUT','Zoem','Voorkoms','XML (GCam)','Verstaan','Soek taal...','Herstel','Herstel alles','Foto-instellings',
    'Video-instellings','Live Foto 30fps','LOG-profiel','Werkverrigting','Verhouding','Foto-resolusie','Video-resolusie','FPS','Stabiliseerder','Flits',
    'Tydteller','Live-duur','Rooster','Waterpas','Sluiterklank','Volume = foto','Temakleur','Glasdeursigt.','Glasvervaag','Soeker',
    'Watermerk','Taal (50)','Ligmodus','Oor Voidcam','Voer LUT in','LUT-sterkte','Demp lig','Skerpheid','Auto HDR HD+','Toon',
    'Beligting','Kontras','Versadiging','Warmte','Tint','Vignet','Filmkorrel','Zoem gladheid','Maks zoem','Zoemspoed',
    'Voeg zoem by','Pas toe','Galery','Terug kamera','Alles','Foto\'s','Video\'s','Gunstelinge','Skrap','Kanselleer',
    'Deel','Stoor kopie','Voer .xml in','XML-sterkte','Sit XML af','Sit LUT/XML af','Geen XML gestoor','Aktiewe lae','Gestoor','Pers','Pienk'
  ],
  my: [
    'ကင်မရာ','LUT','ချဲ့','အပြင်အဆင်','XML (GCam)','နားလည်ပါပြီ','ဘာသာစကား ရှာ...','ပြန်စ','အကုန်ပြန်စ','ဓာတ်ပုံ ထိန်းချုပ်',
    'ဗီဒီယို ထိန်းချုပ်','Live ဓာတ်ပုံ 30fps','LOG ပရိုဖိုင်','စွမ်းဆောင်ရည်','အချိုး','ဓာတ်ပုံ အရည်အသွေး','ဗီဒီယို အရည်အသွေး','FPS','တည်ငြိမ်စနစ်','ဖလက်ရှ်',
    'အချိန်မှတ်','Live ကြာချိန်','ဇယားကွက်','ရေချိန်','ရှัตတာသံ','အသံခလုတ် ရိုက်','အရောင်','ဖန်အကြည်','ဖန်မှုန်','မြင်ကွင်း',
    'ရေစာ','ဘာသာစကား (၅၀)','ပေါ့ပါးမုဒ်','Voidcam အကြောင်း','LUT ထည့်','LUT အား','အလင်းလျှော့','ပြတ်သားမှု','Auto HDR HD+','အရောင်ချိန်',
    'အလင်း (EV)','ကွာခြားမှု','အရောင်စို','နွေးမှု','Tint','အနားမှောင်','Grain','ချဲ့ညက်ညောမှု','အများဆုံးချဲ့','ချဲ့အမြန်နှုန်း',
    'ချဲ့ထည့်','သုံးမယ်','ပြခန်း','ကင်မရာပြန်','အားလုံး','ဓာတ်ပုံ','ဗီဒီယို','အကြိုက်ဆုံး','ဖျက်','ပယ်ဖျက်',
    'မျှဝေ','မိတ္တူသိမ်း','.xml ထည့်','XML အား','XML ပိတ်','LUT & XML ပိတ်','XML မရှိသေး','သုံးနေသောအလွှာ','သိမ်းပြီး','ခရမ်း','ပန်းရောင်'
  ],
  km: [
    'កាមេរ៉ា','LUT','ពង្រីក','រូបរាង','XML (GCam)','យល់ហើយ','ស្វែងរកភាសា...','កំណត់ឡើងវិញ','កំណត់ទាំងអស់','បញ្ជារូបថត',
    'បញ្ជាវីដេអូ','Live Photo 30fps','LOG Profile','ដំណើរការ','សមាមាត្រ','គុណភាពរូប','គុណភាពវីដេអូ','FPS','ទប់រំញ័រ','ភ្លើងហ្វ្លាស',
    'ម៉ោងកំណត់','រយៈពេល Live','ក្រឡាចត្រង្គ','កម្រិតទឹក','សំឡេងថត','ប៊ូតុងសំឡេងថត','ពណ៌','ភាពថ្លាកញ្ចក់','ភាពព្រិលកញ្ចក់','រចនាបថ',
    'សញ្ញាទឹក','ភាសា (50)','របៀបស្រាល','អំពី Voidcam','នាំចូល LUT','កម្រិត LUT','បន្ថយពន្លឺ','ភាពច្បាស់','Auto HDR HD+','កែពណ៌',
    'ពន្លឺ (EV)','កម្រិតពណ៌','តិត្ថិភាព','ភាពកក់ក្តៅ','Tint','គែមងងឹត','គ្រាប់ហ្វីល','ភាពរលូន Zoom','Zoom អតិបរមា','ល្បឿន Zoom',
    'បន្ថែម Zoom','អនុវត្ត','វិចិត្រសាល','ត្រឡប់កាមេរ៉ា','ទាំងអស់','រូបថត','វីដេអូ','ចូលចិត្ត','លុប','បោះបង់',
    'ចែករំលែក','រក្សាទុកច្បាប់','នាំចូល .xml','កម្លាំង XML','បិទ XML','បិទ LUT & XML','គ្មាន XML','ស្រទាប់សកម្ម','បានរក្សាទុក','ស្វាយ','ផ្កាឈូក'
  ],
  lo: [
    'ກ້ອງ','LUT','ຊູມ','ຮູບແບບ','XML (GCam)','ເຂົ້າໃຈແລ້ວ','ຄົ້ນຫາພາສາ...','ຣີເຊັດ','ຣີເຊັດທັງໝົດ','ຕັ້ງຄ່າຮູບ',
    'ຕັ້ງຄ່າວິດີໂອ','Live Photo 30fps','LOG Profile','ປະສິດທິພາບ','ອັດຕາສ່ວນ','ຄວາມລະອຽດຮູບ','ຄວາມລະອຽດວິດີໂອ','FPS','ກັນສັ່ນ','ແຟລຊ',
    'ຕັ້ງເວລາ','ຄວາມຍາວ Live','ຕາຕະລາງ','ລະດັບ','ສຽງຊັດເຕີ','ປຸ່ມສຽງຖ່າຍ','ສີທີມ','ຄວາມໃສແກ້ວ','ຄວາມມົວແກ້ວ','ແບບກ້ອງ',
    'ລາຍນ້ຳ','ພາສາ (50)','ໂໝດເບົາ','ກ່ຽວກັບ Voidcam','ນຳເຂົ້າ LUT','ຄວາມເຂັ້ມ LUT','ຫຼຸດແສງ','ຄວາມຄົມຊັດ','Auto HDR HD+','ປັບໂທນ',
    'ແສງ (EV)','ຄອນທຣາສ','ຄວາມອີ່ມສີ','ຄວາມອຸ່ນ','Tint','ຂອບມືດ','ເກຣນຟີມ','ຄວາມນຸ່ມຊູມ','ຊູມສູງສຸດ','ຄວາມໄວຊູມ',
    'ເພີ່ມຊູມ','ນຳໃຊ້','ຄັງຮູບ','ກັບໄປກ້ອງ','ທັງໝົດ','ຮູບ','ວິດີໂອ','ມັກ','ລຶບ','ຍົກເລີກ',
    'ແບ່ງປັນ','ບັນທຶກສຳເນົາ','ນຳເຂົ້າ .xml','ຄວາມແຮງ XML','ປິດ XML','ປິດ LUT & XML','ບໍ່ມີ XML','ຊັ້ນທີ່ໃຊ້','ບັນທຶກແລ້ວ','ມ່ວງ','ບົວ'
  ],
  ta: [
    'கேமரா','LUT','ஜூம்','தோற்றம்','XML (GCam)','புரிந்தது','மொழியைத் தேடு...','மீட்டமை','எல்லாம் மீட்டமை','புகைப்பட அமைப்பு',
    'வீடியோ அமைப்பு','லைவ் போட்டோ 30fps','LOG சுயவிவரம்','செயல்திறன்','விகிதம்','புகைப்பட தரம்','வீடியோ தரம்','FPS','நிலைப்படுத்தி','ஃபிளாஷ்',
    'டைமர்','லைவ் நேரம்','கிரிட்','மட்டம்','ஷட்டர் ஒலி','ஒலி பொத்தான் ஷட்டர்','தீம் நிறம்','கண்ணாடி வெளிப்படை','கண்ணாடி மங்கல்','வியூஃபைண்டர்',
    'வாட்டர்மார்க்','மொழி (50)','இலகு முறை','Voidcam பற்றி','LUT இறக்கு','LUT தீவிரம்','ஒளி குறை','கூர்மை','Auto HDR HD+','நிறம் சரிசெய்',
    'வெளிப்பாடு','மாறுபாடு','செறிவு','வெப்பம்','டின்ட்','விக்னெட்','ஃபிலிம் கிரைன்','ஜூம் மென்மை','அதிகபட்ச ஜூம்','ஜூம் வேகம்',
    'ஜூம் சேர்','பயன்படுத்து','கேலரி','கேமரா திரும்பு','அனைத்தும்','படங்கள்','வீடியோ','பிடித்தவை','நீக்கு','ரத்து',
    'பகிர்','நகல் சேமி','.xml இறக்கு','XML சக்தி','XML நிறுத்து','LUT & XML நிறுத்து','XML இல்லை','செயலில் உள்ளவை','சேமித்தது','ஊதா','இளஞ்சிவப்பு'
  ],
  te: [
    'కెమెరా','LUT','జూమ్','రూపం','XML (GCam)','అర్థమైంది','భాషను వెతకండి...','రీసెట్','అన్నీ రీసెట్','ఫోటో నియంత్రణ',
    'వీడియో నియంత్రణ','లైవ్ ఫోటో 30fps','LOG ప్రొఫైల్','పనితీరు','నిష్పత్తి','ఫోటో రిజల్యూషన్','వీడియో రిజల్యూషన్','FPS','స్టెబిలైజర్','ఫ్లాష్',
    'టైమర్','లైవ్ సమయం','గ్రిడ్','లెవెల్','షట్టర్ శబ్దం','వాల్యూమ్ షట్టర్','థీమ్ రంగు','గ్లాస్ పారదర్శకత','గ్లాస్ బ్లర్','వ్యూఫైండర్',
    'వాటర్‌మార్క్','భాష (50)','లైట్ మోడ్','Voidcam గురించి','LUT దిగుమతి','LUT తీవ్రత','కాంతి తగ్గించు','పదును','Auto HDR HD+','టోన్ సర్దుబాటు',
    'ఎక్స్‌పోజర్','కాంట్రాస్ట్','సంతృప్తత','వెచ్చదనం','టింట్','విగ్నెట్','ఫిల్మ్ గ్రెయిన్','జూమ్ మృదుత్వం','గరిష్ట జూమ్','జూమ్ వేగం',
    'జూమ్ చేర్చు','వర్తింపజేయి','గ్యాలరీ','కెమెరాకు వెళ్ళు','అన్నీ','ఫోటోలు','వీడియోలు','ఇష్టమైనవి','తొలగించు','రద్దు',
    'షేర్','కాపీ సేవ్','.xml దిగుమతి','XML శక్తి','XML ఆపు','LUT & XML ఆపు','XML లేదు','సక్రియ పొరలు','సేవ్ అయింది','ఊదా','గులాబీ'
  ],
  et: [
    'Kaamera','LUT','Suum','Välimus','XML (GCam)','Selge','Otsi keelt...','Lähtesta','Lähtesta kõik','Foto sätted',
    'Video sätted','Live Foto 30fps','LOG-profiil','Jõudlus','Kuvasuhe','Foto resolutsioon','Video resolutsioon','FPS','Stabilisaator','Välk',
    'Taimer','Live kestus','Ruudustik','Lood','Katikuheli','Helitugevus = foto','Teemavärv','Klaasi läbipaistv.','Klaasi hägusus','Pildiotsija',
    'Vesimärk','Keel (50)','Kerge režiim','Voidcam info','Impordi LUT','LUT tugevus','Summuta valgus','Teravus','Auto HDR HD+','Toonid',
    'Säritus','Kontrast','Küllastus','Soojus','Toon','Vinjett','Filmiteralisus','Suumi sujuvus','Max suum','Suumi kiirus',
    'Lisa suum','Rakenda','Galerii','Kaamerasse','Kõik','Fotod','Videod','Lemmikud','Kustuta','Tühista',
    'Jaga','Salvesta koopia','Impordi .xml','XML tugevus','XML välja','LUT & XML välja','XML puudub','Aktiivsed kihid','Salvestatud','Lilla','Roosa'
  ],
  lt: [
    'Kamera','LUT','Priart.','Išvaizda','XML (GCam)','Supratau','Ieškoti kalbos...','Atstatyti','Atstatyti viską','Foto nustatymai',
    'Video nustatymai','Live Foto 30fps','LOG profilis','Našumas','Proporcija','Foto raiška','Video raiška','FPS','Stabilizatorius','Blykstė',
    'Laikmatis','Live trukmė','Tinklelis','Gulsčiukas','Užrakto garsas','Garsumas = foto','Temos spalva','Stiklo skaidrumas','Stiklo suliejimas','Ieškiklis',
    'Vandens ženklas','Kalba (50)','Lengvas režimas','Apie Voidcam','Importuoti LUT','LUT stiprumas','Prislopinti šviesą','Ryškumas','Auto HDR HD+','Tonai',
    'Ekspozicija','Kontrastas','Sodrumas','Šiluma','Atspalvis','Vinjetė','Filmo grūdas','Priart. švelnumas','Maks. priart.','Priart. greitis',
    'Pridėti zoom','Taikyti','Galerija','Į kamerą','Visi','Nuotraukos','Vaizdo įr.','Mėgstami','Ištrinti','Atšaukti',
    'Dalintis','Išsaugoti kopiją','Importuoti .xml','XML galia','Išj. XML','Išj. LUT ir XML','Nėra XML','Aktyvūs sluoksniai','Išsaugota','Violetinė','Rožinė'
  ],
};
