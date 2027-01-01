"use client";

import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {
  adminApi,
  AdminRequestError,
  type AdminNotice,
} from "@/lib/adminApi";
import {
  buildNoticeInput,
  dataUrlApproxKb,
  emptyNoticeDraft,
  formatNoticePeriod,
  hidePolicyLabel,
  NOTICE_STATUS_LABEL,
  noticeStatus,
  noticeToDraft,
  thumbnailKind,
  type NoticeDraft,
  type NoticeHideSelection,
  type NoticeStatus,
} from "@/lib/noticeFormat";
import {
  fileToNoticeThumbnail,
  NOTICE_THUMBNAIL_ACCEPT,
  NoticeImageError,
} from "@/lib/noticeImage";
import {NoticeModalView} from "@/components/notice/NoticeModalView";
import {AdminErrorNote, AdminLoadingNote} from "./AdminErrorNote";

const STATUS_STYLE: Record<NoticeStatus, string> = {
  active: "bg-emerald-100 text-emerald-800",
  scheduled: "bg-sky-100 text-sky-800",
  ended: "bg-gray-200 text-gray-600",
  inactive: "bg-amber-200 text-amber-900",
};

const INPUT_CLASS =
  "w-full rounded-xl border border-amber-100 bg-amber-50/50 px-3 py-2 text-sm text-amber-950 outline-none placeholder:text-amber-900/40 focus:border-amber-400 disabled:opacity-60";

function sortNotices(list: AdminNotice[]): AdminNotice[] {
  return [...list].sort(
    (a, b) =>
      b.priority - a.priority ||
      Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
}

function errorText(caught: unknown, fallback: string): string {
  if (caught instanceof AdminRequestError || caught instanceof Error)
    return caught.message || fallback;
  return fallback;
}

type EditorState =
  | {mode: "create"; draft: NoticeDraft}
  | {mode: "edit"; id: string; draft: NoticeDraft};

/**
 * 어드민 콘솔의 `팝업 공지` 탭.
 * 목록(상태 배지·기간·우선순위·숨김 옵션) + 생성/수정 폼 + 실제 홈 모달과 같은 미리보기.
 */
export function AdminNoticesPanel() {
  const [notices, setNotices] = useState<AdminNotice[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [previewing, setPreviewing] = useState<NoticeDraft | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async (signal: AbortSignal) => {
    setError(null);
    try {
      const data = await adminApi.notices(signal);
      if (!signal.aborted) setNotices(sortNotices(data.notices));
    } catch (caught) {
      if (!signal.aborted) setError(caught);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, attempt]);

  function upsertLocal(saved: AdminNotice) {
    setNotices((list) => {
      const base = list ?? [];
      const exists = base.some((item) => item.id === saved.id);
      return sortNotices(
        exists
          ? base.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...base],
      );
    });
  }

  async function toggleActive(row: AdminNotice) {
    setRowBusy(row.id);
    setRowError(null);
    setFlash(null);
    try {
      const saved = await adminApi.updateNotice(row.id, {
        isActive: !row.isActive,
      });
      upsertLocal(saved);
      setFlash(
        saved.isActive
          ? `'${row.title}' 공지를 다시 노출했어요.`
          : `'${row.title}' 공지를 내렸어요(비활성).`,
      );
    } catch (caught) {
      setRowError(errorText(caught, "공지 상태를 바꾸지 못했어요."));
    } finally {
      setRowBusy(null);
    }
  }

  async function remove(row: AdminNotice) {
    if (
      !window.confirm(
        `'${row.title}' 공지를 삭제할까요?\n사용자들의 닫기 기록도 함께 지워지며 되돌릴 수 없어요.`,
      )
    )
      return;
    setRowBusy(row.id);
    setRowError(null);
    setFlash(null);
    try {
      await adminApi.deleteNotice(row.id);
      setNotices((list) =>
        list ? list.filter((item) => item.id !== row.id) : list,
      );
      setFlash(`'${row.title}' 공지를 삭제했어요.`);
    } catch (caught) {
      setRowError(errorText(caught, "공지를 삭제하지 못했어요."));
    } finally {
      setRowBusy(null);
    }
  }

  function handleSaved(saved: AdminNotice, mode: "create" | "edit") {
    upsertLocal(saved);
    setEditor(null);
    setFlash(
      mode === "create"
        ? `'${saved.title}' 공지를 만들었어요.`
        : `'${saved.title}' 공지를 저장했어요.`,
    );
  }

  return (
    <section className="card p-5" aria-labelledby="admin-notices-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="admin-notices-title"
            className="text-base font-black text-amber-950"
          >
            팝업 공지
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-800/70">
            홈(/)에 들어올 때 우선순위가 높은 공지부터 하나씩 팝업으로
            보여줘요. 기록 작성·수정·분석 화면에는 뜨지 않아요.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditor({mode: "create", draft: emptyNoticeDraft()});
            setFlash(null);
            setRowError(null);
          }}
          className="btn-primary shrink-0 px-4 py-2 text-xs"
        >
          ＋ 새 공지 만들기
        </button>
      </div>

      {flash && (
        <p
          role="status"
          className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
        >
          {flash}
        </p>
      )}
      {rowError && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
        >
          {rowError}
        </p>
      )}

      {editor && (
        <AdminNoticeForm
          key={editor.mode === "edit" ? editor.id : "new"}
          initial={editor.draft}
          editingId={editor.mode === "edit" ? editor.id : null}
          onCancel={() => setEditor(null)}
          onPreview={(draft) => setPreviewing(draft)}
          onSaved={(saved) => handleSaved(saved, editor.mode)}
        />
      )}

      <div className="mt-4">
        {error ? (
          <AdminErrorNote error={error} onRetry={() => setAttempt((v) => v + 1)} />
        ) : !notices ? (
          <AdminLoadingNote />
        ) : notices.length === 0 ? (
          <p className="text-xs text-amber-800/70">
            아직 등록한 팝업 공지가 없어요. ‘새 공지 만들기’로 첫 공지를
            등록해 보세요.
          </p>
        ) : (
          <ul className="space-y-3">
            {notices.map((row) => {
              const status = noticeStatus(row);
              const busy = rowBusy === row.id;
              return (
                <li
                  key={row.id}
                  className="rounded-2xl border border-amber-100 bg-white/80 p-4"
                >
                  <div className="flex items-start gap-3">
                    {row.thumbnailUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={row.thumbnailUrl}
                        alt=""
                        className="h-16 w-16 shrink-0 rounded-xl border border-amber-100 bg-amber-50 object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLE[status]}`}
                        >
                          {NOTICE_STATUS_LABEL[status]}
                        </span>
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          우선순위 {row.priority}
                        </span>
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          {hidePolicyLabel(row)}
                        </span>
                      </div>
                      <h3 className="mt-1.5 break-words text-sm font-black text-amber-950">
                        {row.title}
                      </h3>
                      <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-amber-800/80">
                        {row.body}
                      </p>
                      <p className="mt-2 text-[11px] text-amber-700">
                        노출 기간{" "}
                        <span className="tabular-nums">
                          {formatNoticePeriod(row.startsAt, row.endsAt)}
                        </span>{" "}
                        (KST)
                      </p>
                      {row.ctaLabel && row.ctaUrl && (
                        <p className="mt-0.5 break-all text-[11px] text-amber-700">
                          CTA: {row.ctaLabel} → {row.ctaUrl}
                        </p>
                      )}
                      {row.thumbnailUrl && (
                        <p className="mt-0.5 break-all text-[11px] text-amber-700">
                          썸네일:{" "}
                          {thumbnailKind(row.thumbnailUrl) === "data"
                            ? `업로드한 이미지 (약 ${dataUrlApproxKb(row.thumbnailUrl)}KB)`
                            : row.thumbnailUrl}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setEditor({
                          mode: "edit",
                          id: row.id,
                          draft: noticeToDraft(row),
                        });
                        setFlash(null);
                        setRowError(null);
                      }}
                      className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-amber-900"
                    >
                      편집
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewing(noticeToDraft(row))}
                      className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-amber-900"
                    >
                      미리보기
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleActive(row)}
                      className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-amber-900 disabled:opacity-50"
                    >
                      {row.isActive ? "비활성으로 내리기" : "다시 활성화"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(row)}
                      className="rounded-full border border-red-200 bg-white px-3 py-1.5 text-red-700 disabled:opacity-50"
                    >
                      삭제
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {previewing && (
        <NoticePreviewOverlay
          draft={previewing}
          onClose={() => setPreviewing(null)}
        />
      )}
    </section>
  );
}

/** 실제 홈 모달(NoticeModalView)을 그대로 띄우는 미리보기. */
function NoticePreviewOverlay({
  draft,
  onClose,
}: {
  draft: NoticeDraft;
  onClose: () => void;
}) {
  const [selection, setSelection] = useState<NoticeHideSelection>(null);
  const notice = useMemo(
    () => ({
      title: draft.title.trim() || "(제목 없음)",
      body: draft.body.trim() || "(본문 없음)",
      thumbnailUrl: draft.thumbnailUrl,
      allowHideDay: draft.allowHideDay,
      allowHideWeek: draft.allowHideWeek,
      ctaLabel: draft.ctaUrl.trim()
        ? draft.ctaLabel.trim() || "(CTA 라벨)"
        : null,
      ctaUrl: draft.ctaUrl.trim() || null,
    }),
    [draft],
  );
  return (
    <NoticeModalView
      notice={notice}
      selection={selection}
      onToggleHide={setSelection}
      onClose={() => onClose()}
      preview
    />
  );
}

function AdminNoticeForm({
  initial,
  editingId,
  onCancel,
  onPreview,
  onSaved,
}: {
  initial: NoticeDraft;
  editingId: string | null;
  onCancel: () => void;
  onPreview: (draft: NoticeDraft) => void;
  onSaved: (notice: AdminNotice) => void;
}) {
  const [draft, setDraft] = useState<NoticeDraft>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function update(patch: Partial<NoticeDraft>) {
    setDraft((current) => ({...current, ...patch}));
  }

  function handleUrlChange(value: string) {
    const trimmed = value.trim();
    update({thumbnailUrlInput: value, thumbnailUrl: trimmed || null});
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setImageBusy(true);
    try {
      const result = await fileToNoticeThumbnail(file);
      update({thumbnailUrl: result.dataUrl, thumbnailUrlInput: ""});
      if (fileRef.current) fileRef.current.value = "";
    } catch (caught) {
      setError(
        caught instanceof NoticeImageError
          ? caught.message
          : "이미지를 처리하지 못했어요. 다른 파일을 골라 주세요.",
      );
    } finally {
      setImageBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || imageBusy) return;
    const built = buildNoticeInput(draft);
    if (!built.ok) {
      setError(built.message);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = editingId
        ? await adminApi.updateNotice(editingId, built.input)
        : await adminApi.createNotice(built.input);
      onSaved(saved);
    } catch (caught) {
      setError(errorText(caught, "공지를 저장하지 못했어요."));
    } finally {
      setSaving(false);
    }
  }

  const oneTime = !draft.allowHideDay && !draft.allowHideWeek;
  const thumbKind = thumbnailKind(draft.thumbnailUrl);

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-4"
      aria-label={editingId ? "팝업 공지 편집" : "새 팝업 공지"}
    >
      <h3 className="text-sm font-black text-amber-950">
        {editingId ? "공지 편집" : "새 팝업 공지"}
      </h3>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
        >
          {error}
        </p>
      )}

      <label className="mt-3 block">
        <span className="text-xs font-bold text-amber-900">제목</span>
        <input
          type="text"
          value={draft.title}
          maxLength={100}
          placeholder="예: 1월 7일 새벽 서버 점검 안내"
          onChange={(event) => update({title: event.target.value})}
          className={`mt-1 ${INPUT_CLASS}`}
        />
      </label>

      <label className="mt-3 block">
        <span className="text-xs font-bold text-amber-900">본문</span>
        <textarea
          rows={5}
          value={draft.body}
          maxLength={2000}
          placeholder={"줄바꿈은 그대로 유지돼요.\n링크·버튼은 아래 CTA 버튼으로 넣어 주세요."}
          onChange={(event) => update({body: event.target.value})}
          className={`mt-1 resize-y ${INPUT_CLASS}`}
        />
        <span className="mt-1 block text-[11px] text-amber-800/60">
          {draft.body.length}/2000자 · HTML 태그는 실행되지 않고 글자 그대로
          보여요.
        </span>
      </label>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-bold text-amber-900">
            노출 시작 (KST)
          </span>
          <input
            type="datetime-local"
            value={draft.startsAtLocal}
            onChange={(event) => update({startsAtLocal: event.target.value})}
            className={`mt-1 ${INPUT_CLASS}`}
          />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-amber-900">
            노출 종료 (KST)
          </span>
          <input
            type="datetime-local"
            value={draft.endsAtLocal}
            onChange={(event) => update({endsAtLocal: event.target.value})}
            className={`mt-1 ${INPUT_CLASS}`}
          />
        </label>
      </div>
      <p className="mt-1 text-[11px] text-amber-800/60">
        입력한 시각은 한국 시간(KST)으로 해석해 저장해요. 종료 시각은 시작
        시각보다 늦어야 해요.
      </p>

      <fieldset className="mt-4 rounded-2xl border border-amber-100 bg-white/70 p-3">
        <legend className="px-1 text-xs font-bold text-amber-900">
          숨김 옵션
        </legend>
        <label className="flex items-center gap-2 text-xs font-semibold text-amber-900">
          <input
            type="checkbox"
            className="h-4 w-4 accent-amber-700"
            checked={draft.allowHideDay}
            onChange={(event) => update({allowHideDay: event.target.checked})}
          />
          ‘하루 동안 보지 않기’ 선택 박스 보여주기
        </label>
        <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-amber-900">
          <input
            type="checkbox"
            className="h-4 w-4 accent-amber-700"
            checked={draft.allowHideWeek}
            onChange={(event) => update({allowHideWeek: event.target.checked})}
          />
          ‘일주일 동안 보지 않기’ 선택 박스 보여주기
        </label>
        <p
          className={`mt-2 text-[11px] leading-relaxed ${
            oneTime ? "font-bold text-amber-900" : "text-amber-800/60"
          }`}
        >
          {oneTime
            ? "둘 다 끄면 일회용 공지예요. 사용자가 닫으면 그 계정에서는 다시 보지 않아요(기기를 바꿔도 유지)."
            : "선택 박스를 고르고 닫으면 그 기간(24시간·7일) 동안 보이지 않아요. 고르지 않고 닫으면 이번 화면에서만 닫혀요."}
        </p>
      </fieldset>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-bold text-amber-900">우선순위</span>
          <input
            type="number"
            inputMode="numeric"
            step={1}
            min={-1000}
            max={1000}
            value={draft.priority}
            onChange={(event) => update({priority: event.target.value})}
            className={`mt-1 ${INPUT_CLASS}`}
          />
          <span className="mt-1 block text-[11px] text-amber-800/60">
            클수록 먼저 떠요. 같으면 최신 공지가 먼저예요.
          </span>
        </label>
        <label className="mt-1 flex items-start gap-2 text-xs font-semibold text-amber-900 sm:mt-6">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-amber-700"
            checked={draft.isActive}
            onChange={(event) => update({isActive: event.target.checked})}
          />
          <span>
            활성
            <span className="mt-0.5 block text-[11px] font-normal text-amber-800/60">
              시간을 지정하지 않고도 바로 노출하거나 잠시 내려둘 수 있어요.
            </span>
          </span>
        </label>
      </div>

      <fieldset className="mt-4 rounded-2xl border border-amber-100 bg-white/70 p-3">
        <legend className="px-1 text-xs font-bold text-amber-900">
          하단 버튼 (선택)
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-bold text-amber-900">버튼 라벨</span>
            <input
              type="text"
              value={draft.ctaLabel}
              maxLength={30}
              placeholder="예: 자세히 보기"
              onChange={(event) => update({ctaLabel: event.target.value})}
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-amber-900">버튼 URL</span>
            <input
              type="text"
              value={draft.ctaUrl}
              maxLength={1024}
              placeholder="/stats 또는 https://..."
              onChange={(event) => update({ctaUrl: event.target.value})}
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-amber-800/60">
          내부 경로(/...)는 같은 탭에서, https:// 외부 링크는 새 탭에서 열려요.
          라벨과 URL을 함께 입력하거나 함께 비워 주세요.
        </p>
      </fieldset>

      <fieldset className="mt-4 rounded-2xl border border-amber-100 bg-white/70 p-3">
        <legend className="px-1 text-xs font-bold text-amber-900">
          썸네일 (선택)
        </legend>
        {draft.thumbnailUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={draft.thumbnailUrl}
            alt="썸네일 미리보기"
            className="mb-3 h-28 w-full rounded-xl border border-amber-100 bg-amber-50 object-contain"
          />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-bold text-amber-900">
              이미지 파일 업로드
            </span>
            <input
              ref={fileRef}
              type="file"
              accept={NOTICE_THUMBNAIL_ACCEPT}
              disabled={imageBusy || saving}
              onChange={(event) => void handleFile(event.target.files?.[0])}
              className="mt-1 block w-full text-xs text-amber-900 file:mr-2 file:rounded-lg file:border-0 file:bg-amber-100 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-amber-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-amber-900">
              또는 이미지 URL (https)
            </span>
            <input
              type="text"
              value={draft.thumbnailUrlInput}
              placeholder="https://..."
              onChange={(event) => handleUrlChange(event.target.value)}
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </label>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-amber-800/60">
          {imageBusy
            ? "이미지를 줄이는 중이에요…"
            : thumbKind === "data"
              ? `업로드한 이미지를 ${dataUrlApproxKb(draft.thumbnailUrl ?? "")}KB로 줄여 저장할 예정이에요.`
              : "파일은 브라우저에서 가로세로 800px 이하로 줄이고 압축해 500KB 이하 png·jpeg·webp·gif로 저장해요. 큰 파일은 자동으로 JPEG로 바뀌어요."}
        </p>
        {draft.thumbnailUrl && (
          <button
            type="button"
            onClick={() => {
              update({thumbnailUrl: null, thumbnailUrlInput: ""});
              if (fileRef.current) fileRef.current.value = "";
            }}
            className="mt-2 rounded-full border border-amber-200 bg-white px-3 py-1 text-[11px] font-bold text-amber-900"
          >
            썸네일 지우기
          </button>
        )}
      </fieldset>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={saving || imageBusy}
          className="btn-primary px-4 py-2.5 text-xs disabled:opacity-50"
        >
          {saving ? "저장 중…" : editingId ? "수정 저장" : "공지 만들기"}
        </button>
        <button
          type="button"
          onClick={() => onPreview(draft)}
          className="btn-outline px-4 py-2.5 text-xs"
        >
          미리보기
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="btn-outline px-4 py-2.5 text-xs disabled:opacity-50"
        >
          취소
        </button>
      </div>
    </form>
  );
}
