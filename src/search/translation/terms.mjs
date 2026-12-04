// Each row records common software search terms for the same concept.
export const languages = Object.freeze([
  "en", "zh-Hans", "es", "pt", "ru", "ja", "ko", "de", "fr",
  "id", "hi", "ar", "it", "tr", "vi", "th", "pl"
]);

const concepts = [
  "task queue|任务队列|cola de tareas|fila de tarefas|очередь задач|タスクキュー|작업 큐|Aufgabenwarteschlange|file de tâches|antrean tugas|कार्य कतार|طابور المهام|coda di attività|görev kuyruğu|hàng đợi tác vụ|คิวงาน|kolejka zadań",
  "database backup|数据库备份|copia de seguridad de base de datos|backup de banco de dados|резервное копирование базы данных|データベースバックアップ|데이터베이스 백업|Datenbanksicherung|sauvegarde de base de données|cadangan basis data|डेटाबेस बैकअप|نسخ احتياطي لقاعدة البيانات|backup del database|veritabanı yedekleme|sao lưu cơ sở dữ liệu|สำรองฐานข้อมูล|kopia zapasowa bazy danych",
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
  "dependency injection|依赖注入|inyección de dependencias|injeção de dependências|внедрение зависимостей|依存性の注入|의존성 주입|Abhängigkeitsinjektion|injection de dépendances|injeksi dependensi|निर्भरता इंजेक्शन|حقن التبعيات|iniezione delle dipendenze|bağımlılık enjeksiyonu|tiêm phụ thuộc|การฉีดการพึ่งพา|wstrzykiwanie zależności"
].map(row => row.split("|"));

function termKey(text) {
  return text.normalize("NFC").trim().toLowerCase().replace(/[-‐‑\s]+/gu, " ");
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
  const source = [...matches[0].sources].find(language => matches.every(match => match.sources.has(language)));
  if (!source) return;
  return {
    source,
    translations: new Map(languages.map((language, index) =>
      [language, matches.map(({ terms }) => terms[index])]))
  };
}
