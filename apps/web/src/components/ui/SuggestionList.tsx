"use client";

import type {MouseEvent} from "react";

/**
 * 자동완성 후보 목록.
 * 행을 누르면 입력창에 채워지고, 숨김을 지원하면 오른쪽에 × 를 표시한다.
 * × 를 눌러도 입력창 포커스가 빠지지 않도록 mousedown 기본 동작을 막는다.
 */
export function SuggestionList({
  items,
  onSelect,
  onHide,
  className = "",
  itemClassName = "",
}: {
  items: string[];
  onSelect: (item: string) => void;
  onHide?: (item: string) => void;
  className?: string;
  itemClassName?: string;
}) {
  if (!items.length) return null;
  const keepFocus = (event: MouseEvent<HTMLButtonElement>) =>
    event.preventDefault();

  return (
    <ul
      className={`absolute z-20 mt-1 w-full overflow-hidden border border-amber-100 bg-white shadow-lg ${className}`}
    >
      {items.map((item) => (
        <li
          key={item}
          className="flex items-stretch border-b border-amber-50 last:border-b-0"
        >
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onSelect(item)}
            className={`min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm active:bg-amber-50 ${itemClassName}`}
          >
            {item}
          </button>
          {onHide && (
            <button
              type="button"
              aria-label={`${item} 자동완성에서 숨기기`}
              title="자동완성에서 숨기기"
              onMouseDown={keepFocus}
              onClick={(event) => {
                // 행 선택(입력창 채우기)으로 번지지 않게 막는다.
                event.stopPropagation();
                onHide(item);
              }}
              className="grid w-11 shrink-0 place-items-center border-l border-amber-50 text-lg leading-none text-rose-400 active:bg-rose-50"
            >
              ×
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** 방금 숨긴 후보를 바로 되돌릴 수 있게 알려준다. */
export function SuggestionUndo({
  label,
  onRestore,
}: {
  label: string | null;
  onRestore: () => void;
}) {
  if (!label) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-gray-400">
      <span className="truncate">‘{label}’ 자동완성에서 숨김</span>
      <button
        type="button"
        onClick={onRestore}
        className="shrink-0 font-bold text-amber-600 underline"
      >
        되돌리기
      </button>
    </p>
  );
}
