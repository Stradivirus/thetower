/**
 * 파일명: thetower/front/src/components/Modal/DatSync/DatSyncGuideView.tsx
 * 용도: playerInfo.dat 로컬 업로드 및 Google Apps Script 연동 방법 전체 안내 뷰
 */
import { useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';

export const APPS_SCRIPT_TEMPLATE = `// Google Apps Script (script.google.com) — 최신 .dat 조회용 웹앱
const FOLDER_ID = '여기에_구글드라이브_폴더_ID_입력';
const SECRET_KEY = '여기에_본인_비밀번호_입력';

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const key = String(params.key || '');
    if (!SECRET_KEY || SECRET_KEY === '여기에_본인_비밀번호_입력') {
      return jsonOut({ ok: false, error: 'SECRET_KEY를 먼저 설정해 주세요.' });
    }
    if (key !== SECRET_KEY) {
      return jsonOut({ ok: false, error: '비밀번호(key)가 일치하지 않습니다.' });
    }
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const files = folder.getFiles();
    let latest = null, latestMs = -1;
    while (files.hasNext()) {
      const f = files.next();
      if (f.isTrashed()) continue;
      if (!f.getName().toLowerCase().endsWith('.dat')) continue;
      const ms = f.getLastUpdated().getTime();
      if (!latest || ms > latestMs) { latest = f; latestMs = ms; }
    }
    if (!latest) return jsonOut({ ok: false, error: '폴더에 .dat 파일이 없습니다.' });
    const payload = {
      ok: true,
      id: latest.getId(),
      name: latest.getName(),
      updatedMs: latestMs,
      size: latest.getSize(),
    };
    if (String(params.meta || '') !== '1') {
      payload.base64 = Utilities.base64Encode(latest.getBlob().getBytes());
    }
    return jsonOut(payload);
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

interface Props {
  onBack: () => void;
  onError: (msg: string) => void;
}

export default function DatSyncGuideView({ onBack, onError }: Props) {
  const [copiedScript, setCopiedScript] = useState(false);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      onError('클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
    }
  };

  return (
    <div className="space-y-6 text-sm leading-relaxed text-slate-300">
      {/* 방법 1 */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 space-y-2.5">
        <div className="text-base font-bold text-white">
          방법 1. 로컬 파일 직접 업로드 (가장 간편 · 설정 불필요)
        </div>
        <ul className="list-disc pl-5 space-y-2 text-slate-300">
          <li>
            안드로이드 / LDCloud / BlueStacks 경로:
            <br />
            <code className="inline-block mt-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-blue-300 text-xs break-all border border-slate-800">
              /Android/data/com.TechTreeGames.TheTower/files/playerInfo.dat
            </code>
          </li>
          <li>
            해당 파일을 PC/폰으로 복사하거나 공유한 뒤, 동기화 화면의 드롭 영역에 끌어다 놓으면 최근 전투 최대 29판·티어·모듈·스톤이 한 번에 분석됩니다.
          </li>
        </ul>
      </div>

      {/* 방법 2 */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-base font-bold text-emerald-400">
            방법 2. Google Drive 원클릭 연동 (Apps Script · 최초 1회)
          </span>
          <button
            type="button"
            onClick={handleCopyScript}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white transition-colors"
          >
            {copiedScript ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            {copiedScript ? '코드 복사 완료!' : 'Apps Script 코드 복사'}
          </button>
        </div>
        <ol className="list-decimal pl-5 space-y-3 text-slate-300">
          <li>
            Google Drive에 <code className="text-blue-300">playerInfo.dat</code>를 올릴 폴더를 만들고, 주소창의 폴더 ID를 복사합니다.
            <br />
            <span className="text-slate-400">
              (예: drive/folders/<b className="text-white font-bold">1AbCdEf...</b>)
            </span>
          </li>
          <li>
            <a
              href="https://script.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:underline font-semibold"
            >
              script.google.com
            </a>
            에서 <b className="text-white">[새 프로젝트]</b>를 열고 위 <b className="text-white">「Apps Script 코드 복사」</b> 내용을 붙여넣은 뒤, <code className="text-emerald-300">FOLDER_ID</code>와 <code className="text-emerald-300">SECRET_KEY</code>를 본인 값으로 수정해 저장합니다.
          </li>
          <li>
            우측 상단 <b className="text-white">[배포] → [새 배포] → 유형: [웹 앱]</b> 선택 후, 실행: <b className="text-white">나</b> / 액세스 권한: <b className="text-white">모든 사용자</b>로 배포하고 발급된 <code className="text-blue-300">/exec</code> URL을 복사합니다.
          </li>
          <li>
            동기화 화면에 웹앱 URL과 설정한 비밀번호를 넣으면 이후부터 드라이브에 <code className="text-blue-300">playerInfo.dat</code>를 올릴 때마다 버튼 한 번으로 자동 동기화됩니다.
          </li>
        </ol>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
        >
          <ArrowLeft size={16} />
          동기화 화면으로 돌아가기
        </button>
      </div>
    </div>
  );
}
