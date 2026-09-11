export function minutesInputToSeconds(value: string) { if (!value.trim()) return null; const minutes=Number(value.replace(',','.')); return Number.isFinite(minutes)&&minutes>0?Math.round(minutes*60):null; }
export function secondsToMinutesInput(seconds: number | null) { return seconds===null?'':String(seconds/60); }
