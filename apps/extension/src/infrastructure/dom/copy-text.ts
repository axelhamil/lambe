function copyFromEvent(text: string): boolean {
  const fill = (event: ClipboardEvent): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
    event.clipboardData?.setData("text/plain", text);
  };

  window.addEventListener("copy", fill, { capture: true });

  const copied = document.execCommand("copy");

  window.removeEventListener("copy", fill, { capture: true });

  return copied;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);

    return true;
  } catch {
    return copyFromEvent(text);
  }
}
