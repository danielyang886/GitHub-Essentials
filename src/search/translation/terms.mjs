// Each row records common software search terms for the same concept.
export const languages = Object.freeze([
  "en", "zh-Hans", "es", "pt", "ru", "ja", "ko", "de", "fr",
  "id", "hi", "ar", "it", "tr", "vi", "th", "pl"
]);

const concepts = [
  "task queue|任务队列|cola de tareas|fila de tarefas|очередь задач|タスクキュー|작업 큐|Aufgabenwarteschlange|file de tâches|antrean tugas|कार्य कतार|طابور المهام|coda di attività|görev kuyruğu|hàng đợi tác vụ|คิวงาน|kolejka zadań",
  "database backup|数据库备份|copia de seguridad de base de datos|backup de banco de dados|резервное копирование базы данных|データベースバックアップ|데이터베이스 백업|Datenbanksicherung|sauvegarde de base de données|cadangan basis data|डेटाबेस बैकअप|نسخ احتياطي لقاعدة البيانات|backup del database|veritabanı yedekleme|sao lưu cơ sở dữ liệu|สำรองฐานข้อมูล|kopia zapasowa bazy danych",
  "machine learning|机器学习|aprendizaje automático|aprendizado de máquina|машинное обучение|機械学習|기계 학습|maschinelles Lernen|apprentissage automatique|pembelajaran mesin|मशीन लर्निंग|تعلم الآلة|apprendimento automatico|makine öğrenmesi|học máy|การเรียนรู้ของเครื่อง|uczenie maszynowe",
  "machine translation|机器翻译|traducción automática|tradução automática|машинный перевод|機械翻訳|기계 번역|maschinelle Übersetzung|traduction automatique|terjemahan mesin|मशीन अनुवाद|الترجمة الآلية|traduzione automatica|makine çevirisi|dịch máy|การแปลด้วยเครื่อง|tłumaczenie maszynowe",
  "incremental backup|增量备份|copia de seguridad incremental|backup incremental|инкрементное резервное копирование|増分バックアップ|증분 백업|inkrementelle Sicherung|sauvegarde incrémentielle|pencadangan inkremental|वृद्धिशील बैकअप|نسخ احتياطي تزايدي|backup incrementale|artımlı yedekleme|sao lưu gia tăng|การสำรองข้อมูลส่วนเพิ่ม|przyrostowa kopia zapasowa",
  "rate limiter|限流器|limitador de tasa|limitador de taxa|ограничитель частоты запросов|レートリミッター|요청 제한기|Ratenbegrenzer|limiteur de débit|pembatas laju permintaan|अनुरोध दर सीमक|محدد معدل الطلبات|limitatore di frequenza|istek hız sınırlayıcı|bộ giới hạn tốc độ yêu cầu|ตัวจำกัดอัตราคำขอ|ogranicznik częstotliwości żądań",
  "cache invalidation|缓存失效|invalidación de caché|invalidação de cache|инвалидация кэша|キャッシュ無効化|캐시 무효화|Cache-Invalidierung|invalidation du cache|invalidasi cache|कैश अमान्यकरण|إبطال ذاكرة التخزين المؤقت|invalidazione della cache|önbellek geçersiz kılma|vô hiệu hóa bộ nhớ đệm|การทำให้แคชใช้ไม่ได้|unieważnianie pamięci podręcznej",
  "static site generator|静态网站生成器|generador de sitios estáticos|gerador de sites estáticos|генератор статических сайтов|静的サイトジェネレーター|정적 사이트 생성기|statischer Seitengenerator|générateur de sites statiques|generator situs statis|स्थिर साइट जनरेटर|مولد مواقع ثابتة|generatore di siti statici|statik site oluşturucu|trình tạo trang web tĩnh|ตัวสร้างเว็บไซต์แบบคงที่|generator stron statycznych",
  "event-driven architecture|事件驱动架构|arquitectura dirigida por eventos|arquitetura orientada a eventos|событийно-ориентированная архитектура|イベント駆動アーキテクチャ|이벤트 기반 아키텍처|ereignisgesteuerte Architektur|architecture événementielle|arsitektur berbasis peristiwa|घटना संचालित वास्तुकला|معمارية مدفوعة بالأحداث|architettura guidata dagli eventi|olay güdümlü mimari|kiến trúc hướng sự kiện|สถาปัตยกรรมขับเคลื่อนด้วยเหตุการณ์|architektura sterowana zdarzeniami",
  "password manager|密码管理器|gestor de contraseñas|gerenciador de senhas|менеджер паролей|パスワードマネージャー|비밀번호 관리자|Passwortmanager|gestionnaire de mots de passe|pengelola kata sandi|पासवर्ड प्रबंधक|مدير كلمات المرور|gestore di password|parola yöneticisi|trình quản lý mật khẩu|ตัวจัดการรหัสผ่าน|menedżer haseł",
  "file manager|文件管理器|gestor de archivos|gerenciador de arquivos|файловый менеджер|ファイルマネージャー|파일 관리자|Dateimanager|gestionnaire de fichiers|pengelola berkas|फ़ाइल प्रबंधक|مدير الملفات|gestore di file|dosya yöneticisi|trình quản lý tệp|ตัวจัดการไฟล์|menedżer plików",
  "unit testing|单元测试|pruebas unitarias|testes unitários|модульное тестирование|単体テスト|단위 테스트|Komponententests|tests unitaires|pengujian unit|इकाई परीक्षण|اختبار الوحدة|test unitari|birim testi|kiểm thử đơn vị|การทดสอบหน่วย|testy jednostkowe",
  "load balancer|负载均衡器|balanceador de carga|balanceador de carga|балансировщик нагрузки|ロードバランサー|로드 밸런서|Lastverteiler|répartiteur de charge|penyeimbang beban|लोड बैलेंसर|موازن الحمل|bilanciatore di carico|yük dengeleyici|bộ cân bằng tải|ตัวกระจายภาระงาน|moduł równoważenia obciążenia",
  "command line interface|命令行界面|interfaz de línea de comandos|interface de linha de comando|интерфейс командной строки|コマンドラインインターフェース|명령줄 인터페이스|Kommandozeilenschnittstelle|interface en ligne de commande|antarmuka baris perintah|कमांड लाइन इंटरफ़ेस|واجهة سطر الأوامر|interfaccia a riga di comando|komut satırı arayüzü|giao diện dòng lệnh|ส่วนติดต่อบรรทัดคำสั่ง|interfejs wiersza poleceń",
  "dependency injection|依赖注入|inyección de dependencias|injeção de dependências|внедрение зависимостей|依存性の注入|의존성 주입|Abhängigkeitsinjektion|injection de dépendances|injeksi dependensi|निर्भरता इंजेक्शन|حقن التبعيات|iniezione delle dipendenze|bağımlılık enjeksiyonu|tiêm phụ thuộc|การฉีดการพึ่งพา|wstrzykiwanie zależności",
  "full-text search|全文搜索|búsqueda de texto completo|busca de texto completo|полнотекстовый поиск|全文検索|전문 검색|Volltextsuche|recherche en texte intégral|pencarian teks lengkap|पूर्ण पाठ खोज|البحث في النص الكامل|ricerca a testo completo|tam metin arama|tìm kiếm toàn văn|การค้นหาข้อความแบบเต็ม|wyszukiwanie pełnotekstowe",
  "terminal emulator|终端模拟器|emulador de terminal|emulador de terminal|эмулятор терминала|端末エミュレーター|터미널 에뮬레이터|Terminalemulator|émulateur de terminal|emulator terminal|टर्मिनल एमुलेटर|محاكي طرفية|emulatore di terminale|terminal emülatörü|trình giả lập thiết bị đầu cuối|โปรแกรมจำลองเทอร์มินัล|emulator terminala",
  "package manager|包管理器|gestor de paquetes|gerenciador de pacotes|менеджер пакетов|パッケージマネージャー|패키지 관리자|Paketmanager|gestionnaire de paquets|pengelola paket|पैकेज प्रबंधक|مدير الحزم|gestore di pacchetti|paket yöneticisi|trình quản lý gói|ตัวจัดการแพ็กเกจ|menedżer pakietów",
  "syntax highlighting|语法高亮|resaltado de sintaxis|realce de sintaxe|подсветка синтаксиса|シンタックスハイライト|구문 강조|Syntaxhervorhebung|coloration syntaxique|penyorotan sintaks|सिंटैक्स हाइलाइटिंग|تمييز بناء الجملة|evidenziazione della sintassi|sözdizimi vurgulama|tô sáng cú pháp|การเน้นไวยากรณ์|podświetlanie składni",
  "image compression|图像压缩|compresión de imágenes|compressão de imagens|сжатие изображений|画像圧縮|이미지 압축|Bildkompression|compression d’image|kompresi gambar|छवि संपीड़न|ضغط الصور|compressione delle immagini|görüntü sıkıştırma|nén hình ảnh|การบีบอัดรูปภาพ|kompresja obrazów",
  "log rotation|日志轮转|rotación de registros|rotação de logs|ротация логов|ログローテーション|로그 로테이션|Log-Rotation|rotation des journaux|rotasi log|लॉग रोटेशन|تدوير السجلات|rotazione dei log|günlük döndürme|xoay vòng nhật ký|การหมุนเวียนบันทึก|rotacja logów",
  "filesystem snapshots|文件系统快照|instantáneas del sistema de archivos|instantâneos do sistema de arquivos|снимки файловой системы|ファイルシステムのスナップショット|파일시스템 스냅샷|Dateisystem-Snapshots|instantanés du système de fichiers|snapshot sistem berkas|फ़ाइल सिस्टम स्नैपशॉट|لقطات نظام الملفات|istantanee del file system|dosya sistemi anlık görüntüleri|ảnh chụp hệ thống tệp|สแนปช็อตระบบไฟล์|migawki systemu plików"
].map(row => row.split("|"));

function exactKey(text) {
  return text.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ");
}

function termKey(text) {
  return exactKey(text).replace(/[-‐‑\s]+/gu, " ");
}

const termIndex = new Map();
for (const terms of concepts) {
  for (const [index, term] of terms.entries()) {
    const key = termKey(term);
    const previous = termIndex.get(key);
    if (previous?.terms === terms) previous.sources.add(languages[index]);
    else termIndex.set(key, { terms, sources: new Set([languages[index]]) });
  }
}

export function technicalTerms(texts) {
  if (!texts.length) return;
  const matches = texts.map(text => termIndex.get(termKey(text)));
  if (matches.some(match => !match)) return;
  const candidates = [...matches[0].sources].filter(language => matches.every(match => match.sources.has(language)));
  const source = candidates.find(language => matches.every(({ terms }, index) =>
    exactKey(terms[languages.indexOf(language)]) === exactKey(texts[index]))) || candidates[0];
  if (!source) return;
  return {
    source,
    translations: new Map(languages.map((language, index) =>
      [language, matches.map(({ terms }) => terms[index])]))
  };
}
