import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AppError from "./error";

function findButton(node: ReactNode): ReactElement<{ onClick: () => void }> | null {
  if (node == null || typeof node !== "object" || !("props" in node)) {
    return null;
  }

  const element = node as ReactElement<{ children?: ReactNode }>;
  if (element.type === "button") {
    return element as ReactElement<{ onClick: () => void }>;
  }

  const children = element.props.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      const found = findButton(child);
      if (found) return found;
    }
  }

  return children ? findButton(children) : null;
}

describe("AppError", () => {
  it("explains the failure and wires the retry button to reset", () => {
    const reset = vi.fn();
    const tree = AppError({
      error: new Error("boom"),
      reset,
    });

    const html = renderToStaticMarkup(tree);
    expect(html).toContain("Something went sideways.");
    expect(html).toContain("Try again");

    const button = findButton(tree);
    expect(button).not.toBeNull();
    button?.props.onClick();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
