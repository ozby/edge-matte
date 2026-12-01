import { vi } from "vitest";

// Test environments do not implement blob URLs; assign directly so tests survive unstubAllGlobals.
URL.createObjectURL = vi.fn<typeof URL.createObjectURL>(() => "blob:preview");
URL.revokeObjectURL = vi.fn<typeof URL.revokeObjectURL>();
