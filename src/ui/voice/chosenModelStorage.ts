import type { ModelName } from "../../shared/speechApi";

const STORAGE_KEY = "chosenModel";

export function readChosenModel(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function saveChosenModel(model: ModelName) {
  localStorage.setItem(STORAGE_KEY, model);
}
