import JSZip from 'jszip';
import { CurriculumChapter, CurriculumLesson, GradeLevel } from '../types/physics';
import { getLessonMapping } from './curriculumMapping';
import { escapeHtml } from './mathUtils';

export interface ScormLessonExportInput {
  grade: GradeLevel;
  chapter: CurriculumChapter;
  lesson: CurriculumLesson;
  bookSeries: string;
}

/**
 * Tạo gói bài học chuẩn SCORM 1.2 (imsmanifest.xml + HTML + JS API wrapper thực sự).
 * Gửi điểm số, trạng thái hoàn thành, thời gian học về LMS qua API chuẩn SCORM 1.2;
 * khi chạy độc lập ngoài LMS sẽ tự động lưu tiến độ vào localStorage.
 */
export async function exportLessonAsScorm12Zip(input: ScormLessonExportInput): Promise<void> {
  const { grade, chapter, lesson, bookSeries } = input;
  const safeId = `PLS_${grade}_${lesson.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const titleText = `${lesson.lessonNumber ? `${lesson.lessonNumber}: ` : ''}${lesson.title}`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${safeId}" version="1.2"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG_${safeId}">
    <organization identifier="ORG_${safeId}">
      <title>${escapeHtml(titleText)}</title>
      <item identifier="ITEM_${safeId}" identifierref="RES_${safeId}">
        <title>${escapeHtml(titleText)}</title>
        <adlcp:masteryscore>60</adlcp:masteryscore>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_${safeId}" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html" />
      <file href="scorm_api.js" />
    </resource>
  </resources>
</manifest>`;

  const scormApiJs = `// SCORM 1.2 Runtime Wrapper (chạy chuẩn trên LMS Moodle/Canvas/Blackboard và có fallback localStorage khi chạy độc lập)
(function () {
  var startTime = Date.now();
  var apiHandle = null;
  var initialized = false;
  var storageKey = 'pls_scorm_${safeId}';

  function findAPI(win) {
    var attempts = 0;
    while (win && !win.API && win.parent && win.parent !== win && attempts < 10) {
      attempts++;
      win = win.parent;
    }
    return win && win.API ? win.API : null;
  }

  function getAPI() {
    if (apiHandle) return apiHandle;
    apiHandle = findAPI(window);
    if (!apiHandle && window.opener) {
      apiHandle = findAPI(window.opener);
    }
    return apiHandle;
  }

  function formatScormTime(ms) {
    var totalSec = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return pad(h) + ':' + pad(m) + ':' + pad(s);
  }

  window.PLS_SCORM = {
    isConnectedToLMS: false,
    init: function () {
      var api = getAPI();
      if (api) {
        var res = api.LMSInitialize('');
        initialized = res === 'true' || res === true;
        this.isConnectedToLMS = initialized;
        if (initialized) {
          var status = api.LMSGetValue('cmi.core.lesson_status');
          if (!status || status === 'not attempted') {
            api.LMSSetValue('cmi.core.lesson_status', 'incomplete');
            api.LMSCommit('');
          }
        }
      }
      return this.loadLocal();
    },
    getSuspendData: function () {
      var api = getAPI();
      if (initialized && api) {
        return api.LMSGetValue('cmi.suspend_data') || '';
      }
      return localStorage.getItem(storageKey + '_suspend') || '';
    },
    saveProgress: function (percent, score, passed, suspendJson) {
      var status = passed ? 'passed' : (percent >= 100 ? 'completed' : 'incomplete');
      var sessionTime = formatScormTime(Date.now() - startTime);
      var api = getAPI();
      if (initialized && api) {
        api.LMSSetValue('cmi.core.score.min', '0');
        api.LMSSetValue('cmi.core.score.max', '100');
        api.LMSSetValue('cmi.core.score.raw', String(Math.round(score)));
        api.LMSSetValue('cmi.core.lesson_status', status);
        api.LMSSetValue('cmi.core.session_time', sessionTime);
        if (suspendJson) {
          api.LMSSetValue('cmi.suspend_data', suspendJson.slice(0, 4000));
        }
        api.LMSCommit('');
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify({ percent: percent, score: score, status: status, sessionTime: sessionTime, updatedAt: new Date().toISOString() }));
        if (suspendJson) localStorage.setItem(storageKey + '_suspend', suspendJson);
      } catch (e) {}
    },
    loadLocal: function () {
      try {
        var raw = localStorage.getItem(storageKey);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    finish: function () {
      var api = getAPI();
      if (initialized && api) {
        api.LMSSetValue('cmi.core.session_time', formatScormTime(Date.now() - startTime));
        api.LMSCommit('');
        api.LMSFinish('');
        initialized = false;
      }
    }
  };
})();`;

  const objectivesHtml = (lesson.objectives || [])
    .map((o) => `<li>${escapeHtml(o)}</li>`)
    .join('\n');

  const summaryHtml = (lesson.knowledgeSummary || [])
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('\n');

  const mapping = getLessonMapping(lesson.id);
  const linkedExps = mapping?.experiments2D ?? [];
  const linkedSims = mapping?.sims3D ?? [];
  const linked2dHtml = linkedExps
    .map(
      (exp) =>
        `<li><strong>${escapeHtml(exp.code)}</strong> — ${escapeHtml(exp.title)}</li>`
    )
    .join('\n');
  const linked3dHtml = linkedSims
    .map(
      (sim) =>
        `<li><strong>3D</strong> — ${escapeHtml(sim.title)}</li>`
    )
    .join('\n');
  const linkedSectionHtml =
    linked2dHtml || linked3dHtml
      ? `
    <div class="card">
      <h2>3. Thí nghiệm 2D &amp; Mô phỏng 3D liên kết</h2>
      ${linked2dHtml ? `<div style="font-size:13px;font-weight:700;color:#0369a1;margin:6px 0 4px;">Thí nghiệm 2D (${linkedExps.length})</div><ul>${linked2dHtml}</ul>` : ''}
      ${linked3dHtml ? `<div style="font-size:13px;font-weight:700;color:#4f46e5;margin:10px 0 4px;">Mô phỏng 3D WebGL (${linkedSims.length})</div><ul>${linked3dHtml}</ul>` : ''}
      <p style="font-size:12px;color:#64748b;margin:8px 0 0;">Mở ứng dụng PHYSICS LAB SMART 2026 để thực hành trực tiếp các thí nghiệm tương tác trên.</p>
    </div>`
      : '';
  const selfEvalStepNumber = linkedSectionHtml ? 4 : 3;

  const indexHtml = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleText)} — PHYSICS LAB SMART 2026 (SCORM 1.2)</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; line-height: 1.6; }
    .wrap { max-width: 880px; margin: 0 auto; padding: 24px 16px 48px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 22px; margin-bottom: 16px; }
    .badge { display: inline-block; font-size: 12px; font-weight: 700; color: #0369a1; background: #e0f2fe; padding: 4px 10px; border-radius: 8px; }
    h1 { font-size: 22px; margin: 10px 0 6px; }
    h2 { font-size: 16px; margin: 0 0 10px; color: #0f172a; }
    .check-item { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 8px; cursor: pointer; }
    .btn { background: #0284c7; color: #fff; border: none; border-radius: 10px; padding: 10px 18px; font-weight: 600; cursor: pointer; font-size: 14px; }
    .btn:hover { background: #0369a1; }
    .status { font-size: 13px; color: #334155; background: #f1f5f9; padding: 10px 14px; border-radius: 10px; margin-top: 12px; }
    .footer { text-align: center; font-size: 12px; color: #64748b; margin-top: 24px; }
  </style>
  <script src="scorm_api.js"></script>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="badge">Vật lý ${grade} · ${escapeHtml(bookSeries)} · SCORM 1.2</div>
      <h1>${escapeHtml(titleText)}</h1>
      <div style="font-size:13px;color:#475569;">${escapeHtml(chapter.title)}</div>
    </div>

    <div class="card">
      <h2>1. Yêu cầu cần đạt</h2>
      <ul>${objectivesHtml || '<li>Hoàn thành nội dung trọng tâm của bài học.</li>'}</ul>
    </div>

    <div class="card">
      <h2>2. Tóm tắt kiến thức trọng tâm</h2>
      <ul>${summaryHtml || '<li>Ôn tập định luật, công thức SI và điều kiện áp dụng tương ứng.</li>'}</ul>
    </div>
${linkedSectionHtml}
    <div class="card">
      <h2>${selfEvalStepNumber}. Tự đánh giá &amp; Ghi nhận hoàn thành về LMS</h2>
      <p style="font-size:13px;color:#475569;margin-top:0;">Đánh dấu các mục em đã hoàn thành để cập nhật điểm tiến độ và trạng thái SCORM 1.2.</p>
      <label class="check-item"><input type="checkbox" class="step-chk" /> <span>Đã đọc hiểu mục tiêu và tình huống khởi động của bài học.</span></label>
      <label class="check-item"><input type="checkbox" class="step-chk" /> <span>Đã nắm vững kiến thức trọng tâm và công thức chuẩn SI.</span></label>
      <label class="check-item"><input type="checkbox" class="step-chk" /> <span>Đã thực hành mô phỏng / giải ví dụ vận dụng liên quan.</span></label>
      <label class="check-item"><input type="checkbox" class="step-chk" /> <span>Đã hoàn thành ghi chép kết luận và sẵn sàng làm bài kiểm tra.</span></label>
      <div style="margin-top:12px;">
        <button class="btn" id="btnSave">Lưu tiến độ &amp; Gửi kết quả</button>
      </div>
      <div class="status" id="statusBox">Trạng thái: Đang khởi tạo SCORM...</div>
    </div>

    <div class="footer">Copyright @ 2026 - Phát triển bởi Thầy Hồ Nguyễn Đa Thiện</div>
  </div>
  <script>
    var chks = Array.prototype.slice.call(document.querySelectorAll('.step-chk'));
    var statusBox = document.getElementById('statusBox');
    var prev = window.PLS_SCORM.init();
    var suspendRaw = window.PLS_SCORM.getSuspendData();
    if (suspendRaw) {
      try {
        var arr = JSON.parse(suspendRaw);
        if (Array.isArray(arr)) {
          chks.forEach(function (c, i) { c.checked = Boolean(arr[i]); });
        }
      } catch (e) {}
    }
    function updateStatus(msg) {
      var mode = window.PLS_SCORM.isConnectedToLMS ? 'Đã kết nối LMS SCORM 1.2' : 'Chạy độc lập (lưu cục bộ)';
      statusBox.textContent = mode + ' — ' + msg;
    }
    updateStatus(prev ? ('Lần lưu gần nhất: ' + prev.score + '/100 (' + prev.status + ')') : 'Sẵn sàng học tập.');
    document.getElementById('btnSave').addEventListener('click', function () {
      var done = chks.filter(function (c) { return c.checked; }).length;
      var pct = Math.round((done / chks.length) * 100);
      var passed = pct >= 75;
      window.PLS_SCORM.saveProgress(pct, pct, passed, JSON.stringify(chks.map(function (c) { return c.checked; })));
      updateStatus('Đã lưu tiến độ ' + pct + '% (' + (passed ? 'Đạt' : 'Chưa hoàn thành') + ').');
    });
    window.addEventListener('beforeunload', function () {
      window.PLS_SCORM.finish();
    });
  </script>
</body>
</html>`;

  const zip = new JSZip();
  zip.file('imsmanifest.xml', manifestXml);
  zip.file('scorm_api.js', scormApiJs);
  zip.file('index.html', indexHtml);

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `SCORM12_${safeId}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
