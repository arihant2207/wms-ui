import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

interface Credentials {
  username: string;
  password: string;
}

interface LocationRecord {
  code: string;
  is_transfer_point: boolean;
  state: "transfer" | "free" | "occupied";
  pallet: {
    pallet_number: string;
    barcode: string;
    product_name: string;
    quantity: number;
  } | null;
}

const API_BASE_URL = (
  process.env.API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function getRoleCredentials(
  role: "ADMIN" | "AUDITOR" | "TECHNICIAN",
): Credentials {
  const username = process.env[`EVAL_${role}_USERNAME`];
  const password = process.env[`EVAL_${role}_PASSWORD`];
  if (!username || !password) {
    throw new Error(
      `Missing EVAL_${role}_USERNAME or EVAL_${role}_PASSWORD environment variable.`,
    );
  }
  return { username, password };
}

function uniqueId(prefix: string): string {
  const rand = Math.floor(Math.random() * 100000);
  return `${prefix}-${Date.now()}-${rand}`;
}

async function apiLogin(
  request: APIRequestContext,
  role: "ADMIN" | "AUDITOR" | "TECHNICIAN",
): Promise<string> {
  const creds = getRoleCredentials(role);
  const res = await request.post(`${API_BASE_URL}/api/auth/login/`, {
    data: { username: creds.username, password: creds.password },
  });
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { access: string };
  return body.access;
}

async function getLocationsViaApi(
  request: APIRequestContext,
  token: string,
): Promise<LocationRecord[]> {
  const res = await request.get(`${API_BASE_URL}/api/locations/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { locations: LocationRecord[] };
  return body.locations;
}

async function pickFreeCells(
  request: APIRequestContext,
  token: string,
  count: number,
): Promise<string[]> {
  const locations = await getLocationsViaApi(request, token);
  const free = locations
    .filter((loc) => !loc.is_transfer_point && loc.state === "free")
    .map((loc) => loc.code);
  expect(free.length).toBeGreaterThanOrEqual(count);
  return free.slice(0, count);
}

async function apiLoadPallet(
  request: APIRequestContext,
  token: string,
  payload: {
    pallet_number: string;
    barcode: string;
    product_name: string;
    quantity: number;
    location_code: string;
  },
): Promise<void> {
  const res = await request.post(`${API_BASE_URL}/api/pallets/load/`, {
    headers: { Authorization: `Bearer ${token}` },
    data: payload,
  });
  expect(res.status()).toBe(201);
}

async function apiCleanupLocation(
  request: APIRequestContext,
  token: string,
  code: string,
): Promise<void> {
  await request.post(`${API_BASE_URL}/api/locations/${code}/unload/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

async function uiLogin(page: Page, creds: Credentials): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/username/i).fill(creds.username);
  await page.getByLabel(/password/i).fill(creds.password);
  await page.getByRole("button", { name: /sign in/i }).click();
}

test.describe("WMS End-to-End", () => {
  test("login and navigation per role", async ({ page }) => {
    // Technician
    await uiLogin(page, getRoleCredentials("TECHNICIAN"));
    await expect(
      page.getByRole("heading", { name: /warehouse operations/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Operations" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shuttle" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Dashboard" }),
    ).not.toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).not.toBeVisible();
    await page.getByRole("button", { name: /log out/i }).click();

    // Auditor
    await uiLogin(page, getRoleCredentials("AUDITOR"));
    await expect(
      page.getByRole("heading", { name: /auditor dashboard/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Operations" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shuttle" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).not.toBeVisible();
    await page.getByRole("button", { name: /log out/i }).click();

    // Admin
    await uiLogin(page, getRoleCredentials("ADMIN"));
    await expect(
      page.getByRole("heading", { name: /warehouse operations/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Operations" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shuttle" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
  });

  test("technician loads through the dialog, sees pallet details, then unloads", async ({
    page,
    request,
  }) => {
    const token = await apiLogin(request, "TECHNICIAN");
    const [cell] = await pickFreeCells(request, token, 1);
    const palletNumber = uniqueId("E2E-P");
    const barcode = uniqueId("E2E-BC");
    const productName = "E2E Bearing Kit";

    try {
      await uiLogin(page, getRoleCredentials("TECHNICIAN"));
      await expect(
        page.getByRole("heading", { name: /warehouse operations/i }),
      ).toBeVisible();

      await page.getByRole("button", { name: `${cell}, free` }).click();
      await page
        .getByRole("button", { name: new RegExp(`load pallet into ${cell}`, "i") })
        .click();

      const dialog = page.getByRole("dialog", { name: /load pallet/i });
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByLabel(/destination location/i),
      ).toHaveValue(cell);

      await dialog.getByLabel(/pallet number/i).fill(palletNumber);
      await dialog.getByLabel(/barcode/i).fill(barcode);
      await dialog.getByLabel(/product name/i).fill(productName);
      await dialog.getByLabel(/quantity/i).fill("15");
      await dialog.getByRole("button", { name: /^load pallet$/i }).click();

      await expect(
        page.getByText(new RegExp(`loaded pallet ${palletNumber} into ${cell}`, "i")),
      ).toBeVisible();

      // Inspect pallet details
      await page
        .getByRole("button", {
          name: new RegExp(`^${cell}, occupied, pallet ${palletNumber}$`),
        })
        .click();
      const panel = page.getByRole("complementary");
      await expect(panel.getByText(palletNumber)).toBeVisible();
      await expect(panel.getByText(barcode)).toBeVisible();
      await expect(panel.getByText(productName)).toBeVisible();

      // Unload pallet
      await panel.getByRole("button", { name: /unload pallet/i }).click();
      await panel.getByRole("button", { name: /confirm unload/i }).click();

      await expect(
        page.getByText(
          new RegExp(`unloaded pallet ${palletNumber} from ${cell}`, "i"),
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: `${cell}, free` }),
      ).toBeVisible();
    } finally {
      await apiCleanupLocation(request, token, cell);
    }
  });

  test("duplicate pallet number shows an error", async ({ page, request }) => {
    const token = await apiLogin(request, "TECHNICIAN");
    const [cell1, cell2] = await pickFreeCells(request, token, 2);
    const palletNumber = uniqueId("E2E-DUP");

    try {
      await apiLoadPallet(request, token, {
        pallet_number: palletNumber,
        barcode: uniqueId("E2E-BC1"),
        product_name: "Initial Item",
        quantity: 5,
        location_code: cell1,
      });

      await uiLogin(page, getRoleCredentials("TECHNICIAN"));
      await expect(
        page.getByRole("heading", { name: /warehouse operations/i }),
      ).toBeVisible();

      await page.getByRole("button", { name: `${cell2}, free` }).click();
      await page
        .getByRole("button", { name: new RegExp(`load pallet into ${cell2}`, "i") })
        .click();

      const dialog = page.getByRole("dialog", { name: /load pallet/i });
      await dialog.getByLabel(/pallet number/i).fill(palletNumber);
      await dialog.getByLabel(/barcode/i).fill(uniqueId("E2E-BC2"));
      await dialog.getByLabel(/product name/i).fill("Duplicate Attempt");
      await dialog.getByLabel(/quantity/i).fill("10");
      await dialog.getByRole("button", { name: /^load pallet$/i }).click();

      await expect(
        dialog.getByRole("alert").first(),
      ).toContainText(/already in stock/i);
    } finally {
      await apiCleanupLocation(request, token, cell1);
      await apiCleanupLocation(request, token, cell2);
    }
  });

  test("auditor sees map and shuttle but no stock actions, and sees the dashboard", async ({
    page,
    request,
  }) => {
    const techToken = await apiLogin(request, "TECHNICIAN");
    const [cell] = await pickFreeCells(request, techToken, 1);

    await uiLogin(page, getRoleCredentials("AUDITOR"));
    await expect(
      page.getByRole("heading", { name: /auditor dashboard/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /warehouse summary/i }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Operations" }).click();
    await expect(
      page.getByRole("group", { name: /warehouse locations/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /load pallet/i }),
    ).not.toBeVisible();

    await page.getByRole("button", { name: `${cell}, free` }).click();
    await expect(
      page.getByRole("button", { name: /load pallet/i }),
    ).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: /unload pallet/i }),
    ).not.toBeVisible();

    await page.getByRole("link", { name: "Shuttle" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: /shuttle status/i }),
    ).toBeVisible();
    await expect(page.getByRole("progressbar", { name: /shuttle battery/i })).toBeVisible();
  });

  test("a change made through the API appears on an open map within 5 seconds", async ({
    page,
    request,
  }) => {
    const token = await apiLogin(request, "TECHNICIAN");
    const [cell] = await pickFreeCells(request, token, 1);
    const palletNumber = uniqueId("E2E-LIVE");

    try {
      await uiLogin(page, getRoleCredentials("TECHNICIAN"));
      await expect(
        page.getByRole("button", { name: `${cell}, free` }),
      ).toBeVisible();

      await apiLoadPallet(request, token, {
        pallet_number: palletNumber,
        barcode: uniqueId("E2E-BCL"),
        product_name: "Live Sync Item",
        quantity: 12,
        location_code: cell,
      });

      await expect(
        page.getByRole("button", {
          name: new RegExp(`^${cell}, occupied, pallet ${palletNumber}$`),
        }),
      ).toBeVisible({ timeout: 5_000 });
    } finally {
      await apiCleanupLocation(request, token, cell);
    }
  });

  test("admin creates a user, removes its access, and that user cannot log in", async ({
    page,
  }) => {
    const newUsername = `e2e_tech_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const tempPassword = `TempPass!${Date.now()}Aa`;

    await uiLogin(page, getRoleCredentials("ADMIN"));
    await page.getByRole("link", { name: "Users" }).click();
    await expect(
      page.getByRole("heading", { name: /user administration/i }),
    ).toBeVisible();

    await page.getByLabel(/^username$/i).fill(newUsername);
    await page.getByLabel(/^password$/i).fill(tempPassword);
    await page.getByLabel(/^role$/i).selectOption("technician");
    await page.getByRole("button", { name: /create user/i }).click();

    const userRow = page.getByRole("row", { name: new RegExp(newUsername) });
    await expect(userRow).toBeVisible();

    await userRow.getByRole("button", { name: /deactivate/i }).click();
    await page.getByRole("button", { name: /confirm deactivate/i }).click();
    await expect(userRow.getByText(/inactive/i)).toBeVisible();

    await page.getByRole("button", { name: /log out/i }).click();
    await uiLogin(page, { username: newUsername, password: tempPassword });
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("mobile viewport check", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await uiLogin(page, getRoleCredentials("TECHNICIAN"));
    await expect(
      page.getByRole("group", { name: /warehouse locations/i }),
    ).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.getByRole("button", { name: /^load pallet$/i }).click();
    const dialog = page.getByRole("dialog", { name: /load pallet/i });
    await expect(dialog).toBeVisible();

    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(390);

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  });
});

