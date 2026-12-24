const STORAGE_KEY = "chosenMicId";

export function readChosenMicId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function saveChosenMicId(micId: string) {
  localStorage.setItem(STORAGE_KEY, micId);
}

export function removeChosenMicId() {
  localStorage.removeItem(STORAGE_KEY);
}
