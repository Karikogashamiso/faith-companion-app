import { toast } from "sonner";
import { apiErrorMessage } from "./api-error";

/** Says in plain words what didn't work on a screen, and logs the error itself. */
export function errorToast(
  screen: string,
  title: string,
  error: unknown,
  description = apiErrorMessage(error),
): void {
  console.error(`[${screen}] ${title}`, error);
  toast.error(title, { description });
}
