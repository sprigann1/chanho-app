import React from 'react';

// ─── 날짜/시간 선택 (한 줄 간단 입력) ──────────────────────────────────────────
// 현장 수정/추가(실측일·시공일·AS)와 할 일에서 같이 쓰는 입력칸
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
// 06:00 ~ 21:30, 30분 단위
const TIME_OPTIONS = Array.from({ length: 32 }, (_, i) => {
  const h = 6 + Math.floor(i / 2);
  return `${String(h).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
});

function timeLabel(t) {
  const [h, m] = t.split(':').map(Number);
  const period = h < 12 ? '오전' : '오후';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${period} ${h12}:${String(m).padStart(2, '0')}`;
}

export function ScheduleField({ date, time, onDateChange, onTimeChange }) {
  const t = time || '09:00';
  // 기존 데이터에 목록에 없는 시간(예: 09:15)이 있으면 그대로 유지되도록 선택지에 추가
  const options = TIME_OPTIONS.includes(t) ? TIME_OPTIONS : [...TIME_OPTIONS, t].sort();
  const dow = date ? WEEKDAY_KO[new Date(`${date}T00:00:00`).getDay()] : '';
  const fieldStyle = { minHeight: 44, fontSize: 16, padding: '0 10px' };

  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
        <input
          type="date"
          className="form-input"
          value={date || ''}
          onChange={e => onDateChange(e.target.value)}
          style={{ ...fieldStyle, width: '100%' }}
        />
        {date && (
          <span style={{ position: 'absolute', right: 38, top: '50%', transform: 'translateY(-50%)', fontSize: 13, fontWeight: 700, color: dow === '일' ? 'var(--red)' : dow === '토' ? 'var(--primary)' : 'var(--text-3)', pointerEvents: 'none' }}>
            {dow}
          </span>
        )}
      </div>
      <select
        className="form-input"
        value={t}
        onChange={e => onTimeChange(e.target.value)}
        disabled={!date}
        style={{ ...fieldStyle, width: 112, flex: 'none', opacity: date ? 1 : 0.5 }}
        aria-label="시간"
      >
        {options.map(o => <option key={o} value={o}>{timeLabel(o)}</option>)}
      </select>
      {date && (
        <button
          type="button"
          onClick={() => onDateChange('')}
          aria-label="날짜 지우기"
          style={{ width: 36, height: 44, borderRadius: 8, fontSize: 14, fontWeight: 700, color: 'var(--text-3)', background: 'var(--bg)', flexShrink: 0 }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

// 할 일용: 현장 수정과 같은 입력칸.
// 할 일은 저장 형식이 dueDate('YYYY-MM-DD') + dueTime('HH:MM')이고 날짜가 없으면 시간도 비워 두므로,
// 날짜를 고르면 시간이 비어 있을 때 화면에 보이는 오전 9:00을 저장하고, 날짜를 지우면 시간도 지운다.
export function TodoDateField({ date, time, onDateChange, onTimeChange }) {
  return (
    <ScheduleField
      date={date}
      time={time}
      onDateChange={v => {
        onDateChange(v);
        if (!v) onTimeChange('');
        else if (!time) onTimeChange('09:00');
      }}
      onTimeChange={onTimeChange}
    />
  );
}
