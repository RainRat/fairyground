const fs = require("fs");
const { test, expect } = require("@playwright/test");
const path = require("path");

const BASE_PORT = Number(process.env.PORT || 5015);

const DEFAULT_FSF_X_SRC_DIR = path.resolve(
  __dirname,
  "../../Fairy-Stockfish-X/src",
);
const FSF_X_REPO = process.env.FAIRY_FSX_REPO;
const FSF_X_SRC_DIR =
  process.env.FSF_X_SRC ||
  (FSF_X_REPO ? path.join(FSF_X_REPO, "src") : DEFAULT_FSF_X_SRC_DIR);
const FSF_X_BINARY =
  process.env.FSF_X_BIN || path.join(FSF_X_SRC_DIR, "stockfish");
const FSF_X_VARIANTS =
  process.env.FSF_X_VARIANTS || path.join(FSF_X_SRC_DIR, "variants.ini");

function skipIfMissing(filePath, label) {
  test.skip(!fs.existsSync(filePath), `${label} not found: ${filePath}`);
}

async function uploadVariantsIni(page) {
  skipIfMissing(FSF_X_VARIANTS, "Fairy-Stockfish-X variants.ini");
  await openSettings(page);
  await page.setInputFiles("#variants-ini", path.resolve(FSF_X_VARIANTS));
}

async function waitForVariantOption(page, value) {
  await page.waitForFunction(
    (targetValue) => {
      const variantDropdown = document.querySelector("#dropdown-variant");
      if (!variantDropdown) {
        return false;
      }
      return Array.from(variantDropdown.options).some(
        (option) => option.value === targetValue,
      );
    },
    value,
    { timeout: 20000 },
  );
}

async function openSettings(page) {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.waitForFunction(() => {
    const drawer = document.querySelector("div.settings-ui");
    return !!drawer && !drawer.hidden;
  });
}

async function openEngineTab(page) {
  await closeOverlays(page);
  await page.getByRole("button", { name: "Engine", exact: true }).click();
  await page.waitForFunction(() => {
    const tab = document.getElementById("tab-engine");
    return !!tab && !tab.hidden;
  });
}

async function enterSetup(page) {
  await closeOverlays(page);
  const inSetup = await page.evaluate(() => {
    const tab = document.getElementById("tab-setup");
    return !!tab && !tab.hidden;
  });
  if (!inSetup) {
    await page.getByRole("button", { name: "Setup", exact: true }).click();
    await page.waitForFunction(() => {
      const tab = document.getElementById("tab-setup");
      return !!tab && !tab.hidden;
    });
  }
}

async function leaveSetup(page) {
  const inSetup = await page.evaluate(() => {
    const tab = document.getElementById("tab-setup");
    return !!tab && !tab.hidden;
  });
  if (inSetup) {
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.waitForFunction(() => {
      const tab = document.getElementById("tab-setup");
      return !tab || tab.hidden;
    });
  }
}

async function closeOverlays(page) {
  // Dismiss the settings drawer and any open picker dialogs by clicking
  // their backdrops directly, so Playwright actionability cannot be blocked
  // by an overlay that is itself being closed.
  await page.evaluate(() => {
    for (let i = 0; i < 6; i++) {
      const drawer = document.querySelector("div.settings-ui:not([hidden])");
      if (drawer) {
        drawer.querySelector(".drawerbackdrop")?.click();
        continue;
      }
      const backdrop = document.querySelector("div.backdrop:not([hidden])");
      if (backdrop) {
        backdrop.click();
        continue;
      }
      break;
    }
  });
  await page.waitForTimeout(150);
}

async function chooseVariant(page, id) {
  await closeOverlays(page);
  await page.locator("button.pickbtn.variantpick").click();
  await page.locator("#variantsearch").fill(id);
  const row = page.locator("button.pickrow", {
    has: page.locator('span.id.mono:text-is("' + id + '")'),
  });
  await row.first().click();
}

async function startGameWithEngineBlack(page, movetime) {
  // The redesigned UI arms engines only through the New game dialog.
  await closeOverlays(page);
  await page.getByRole("button", { name: "New game" }).click();
  await page.waitForFunction(() =>
    Array.from(
      document.querySelectorAll("div.backdrop:not([hidden]) div.dialog.card"),
    ).some(
      (card) => card.querySelector("h2")?.textContent == "New game",
    ),
  );
  await page.evaluate((movetime) => {
    const dialog = Array.from(
      document.querySelectorAll("div.backdrop:not([hidden]) div.dialog.card"),
    ).find((card) => card.querySelector("h2")?.textContent == "New game");
    const setups = Array.from(dialog.querySelectorAll(".sidesetup"));
    const black = setups[setups.length - 1];
    const selects = black.querySelectorAll("select");
    const player = selects[0];
    player.value = "ext";
    player.dispatchEvent(new Event("change"));
    const mode = selects[1];
    mode.value = "movetime";
    mode.dispatchEvent(new Event("change"));
    if (movetime) {
      const fields = Array.from(black.querySelectorAll("div.field"));
      const movetimeField = fields.find((f) =>
        f.textContent.includes("Move Time (ms)"),
      );
      const input = movetimeField?.querySelector("input[type=number]");
      if (input) {
        input.value = String(movetime);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  }, movetime);
  await page.getByRole("button", { name: "Start game" }).click();
  await page.waitForTimeout(300);
}

async function selectVariantBySearchingTypes(page, targetValue) {
  // The redesigned UI exposes variants through the searchable picker; the
  // legacy type dropdowns are hidden but stay in sync with allvariants.
  await waitForVariantOption(page, targetValue);
  await closeOverlays(page);
  await page.locator("button.pickbtn.variantpick").click();
  await page.locator("#variantsearch").fill(targetValue);
  const found = await page
    .locator("button.pickrow", {
      has: page.locator('span.id.mono:text-is("' + targetValue + '")'),
    })
    .first()
    .isVisible();
  if (!found) {
    await page.keyboard.press("Escape");
    return false;
  }
  return true;
}

async function connectExternalEngineBackend(page) {
  page.once("dialog", (dialog) => dialog.accept(String(BASE_PORT + 1)));
  await openEngineTab(page);
  await page.getByRole("button", { name: "Connect" }).click();
  await page.waitForFunction(
    () =>
      window.fairyground &&
      window.fairyground.BinaryEngineFeature &&
      window.fairyground.BinaryEngineFeature.WebSocketStatus === "CONNECTED",
    { timeout: 15000 },
  );
}

async function loadBlackExternalEngine(page) {
  skipIfMissing(FSF_X_BINARY, "Fairy-Stockfish-X binary");
  await page.evaluate(
    async ({ command, workingDirectory }) => {
      const fge = window.fairyground.BinaryEngineFeature;
      window.__pwEngineLoaded = null;
      window.__pwEngineError = null;

      const engine = new fge.Engine(
        "playwright-fsfx-black",
        command,
        workingDirectory,
        "UCI",
        [{ name: "VariantPath", current: "<empty>" }],
        "BLACK",
        fge.load_engine_timeout,
        fge.ws,
      );
      fge.second_engine = engine;

      await new Promise((resolve) => {
        engine.Load(
          (name, author) => {
            window.__pwEngineLoaded = { name, author };
            resolve();
          },
          (err) => {
            window.__pwEngineError = String(err);
            resolve();
          },
        );
      });
    },
    { command: FSF_X_BINARY, workingDirectory: FSF_X_SRC_DIR },
  );

  await page.waitForFunction(
    () => window.__pwEngineLoaded !== null || window.__pwEngineError !== null,
    { timeout: 20000 },
  );

  const engineError = await page.evaluate(() => window.__pwEngineError);
  expect(engineError).toBeNull();
}

test("built-in variants appear on startup", async ({ page }) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "chess");
  await expect(page.locator("#dropdown-variant")).toContainText("Chess");
});

test("Spell Chess renders full and compact potion cooldowns", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "spell-chess");
  await chooseVariant(page, "spell-chess");
  await page.waitForTimeout(300);

  const startFen =
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[JJFFFFFjjfffff] w KQkq - 0 1";
  const cooldowns = async (extension) => {
    await enterSetup(page);
    await page.fill("#fen", `${startFen} ${extension}`);
    await page.fill("#move", "");
    await page.locator("#setpos").click();
    await page.waitForTimeout(250);
    const readPocketCooldowns = (selector) =>
      page.$$eval(selector, (pieces) =>
        pieces.map((piece) => piece.getAttribute("data-cooldown")).sort(),
      );
    return {
      main: await readPocketCooldowns(
        "#pocket-top piece.spell-cooldown, #pocket-bottom piece.spell-cooldown",
      ),
      mini: await readPocketCooldowns(
        "#pocket-top-mini piece.spell-cooldown, #pocket-bottom-mini piece.spell-cooldown",
      ),
    };
  };

  await expect(await cooldowns("- <1 2 3 4>")).toEqual({
    main: ["1", "2", "3", "4"],
    mini: ["1", "2", "3", "4"],
  });
  await expect(await cooldowns("- <5 6>")).toEqual({
    main: ["5", "5", "6", "6"],
    mini: ["5", "5", "6", "6"],
  });
});

test("Spell Chess highlights the piece action of a compound potion move", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "spell-chess");
  await chooseVariant(page, "spell-chess");
  await page.waitForTimeout(300);

  await enterSetup(page);
  await page.fill("#fen", "K7/6b1/8/4P3/8/8/4R3/7k[JJFFFFFjjfffff] w - - 0 1");
  await page.fill("#move", "j@e5,e2e4");
  await page.locator("#setpos").click();

  // The redesigned layout scales the board, so assert the two highlighted
  // squares relative to the rendered square size instead of fixed pixels.
  const squareSize = await page.evaluate(() => {
    const piece = document.querySelector("#chessground-board piece");
    return piece ? piece.getBoundingClientRect().width : 0;
  });
  const expectedX = Math.round(4 * squareSize);
  await expect
    .poll(() =>
      page.$$eval("square.last-move", (squares) =>
        squares
          .map((square) => square.getAttribute("style"))
          .map((style) => {
            const match = style?.match(/translate\(([\d.]+)px, ([\d.]+)px\)/);
            return match
              ? {
                  x: Math.round(Number(match[1])),
                  y: Math.round(Number(match[2])),
                }
              : null;
          })
          .filter((entry) => entry != null)
          .sort((a, b) => a.y - b.y),
      ),
    )
    .toEqual([
      { x: expectedX, y: Math.round(4 * squareSize) },
      { x: expectedX, y: Math.round(6 * squareSize) },
    ]);
});

test("Spell Chess potion UI uses only the active main-board pocket", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "spell-chess");
  await chooseVariant(page, "spell-chess");
  await page.waitForTimeout(300);

  const pointerDown = (selector) =>
    page.locator(selector).evaluate((piece) => {
      piece.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          isPrimary: true,
          pointerId: 42,
          clientX: 20,
          clientY: 20,
        }),
      );
      return !!document.querySelector(".spell-potion-drag-ghost");
    });

  await expect(
    await pointerDown('#pocket-bottom piece.j-piece[data-color="white"]'),
  ).toBe(true);
  await page.evaluate(() =>
    document.dispatchEvent(
      new PointerEvent("pointercancel", { bubbles: true, pointerId: 42 }),
    ),
  );
  await expect(
    pointerDown('#pocket-top piece.j-piece[data-color="black"]'),
  ).resolves.toBe(false);
  await expect(
    pointerDown('#pocket-bottom-mini piece.j-piece[data-color="white"]'),
  ).resolves.toBe(false);
});

test("Spell Chess keeps a pending cast after an illegal external move", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "spell-chess");
  await chooseVariant(page, "spell-chess");
  await page.waitForTimeout(300);
  await enterSetup(page);
  await page.fill("#fen", "K7/6b1/8/4P3/8/8/4R3/7k[JJFFFFFjjfffff] w - - 0 1");
  await page.fill("#move", "");
  await page.locator("#setpos").click();

  await page.evaluate(() => {
    const potion = document.querySelector(
      '#pocket-bottom piece.j-piece[data-color="white"]',
    );
    const board = document.getElementById("chessground-board");
    const bounds = board.getBoundingClientRect();
    potion.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        isPrimary: true,
        pointerId: 7,
        clientX: 20,
        clientY: 20,
      }),
    );
    document.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        pointerId: 7,
        clientX: bounds.left + (4.5 * bounds.width) / 8,
        clientY: bounds.top + (3.5 * bounds.height) / 8,
      }),
    );
  });
  await expect(page.locator(".spell-potion-marker.jump")).toHaveCount(1);

  await expect(
    page.evaluate(() => window.applyCurrentBoardMove("a1a1")),
  ).resolves.toBe(false);
  await expect(page.locator(".spell-potion-marker.jump")).toHaveCount(1);
});

test("Spell Chess cancels the old cast when a replacement drag misses the board", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "spell-chess");
  await chooseVariant(page, "spell-chess");
  await page.waitForTimeout(300);
  await enterSetup(page);
  await page.fill("#fen", "K7/6b1/8/4P3/8/8/4R3/7k[JJFFFFFjjfffff] w - - 0 1");
  await page.fill("#move", "");
  await page.locator("#setpos").click();

  await page.evaluate(() => {
    const board = document.getElementById("chessground-board");
    const bounds = board.getBoundingClientRect();
    const drag = (selector, pointerId, clientX, clientY) => {
      document.querySelector(selector).dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          isPrimary: true,
          pointerId,
          clientX: 20,
          clientY: 20,
        }),
      );
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          pointerId,
          clientX,
          clientY,
        }),
      );
    };

    drag(
      '#pocket-bottom piece.j-piece[data-color="white"]',
      31,
      bounds.left + (4.5 * bounds.width) / 8,
      bounds.top + (3.5 * bounds.height) / 8,
    );
    drag(
      '#pocket-bottom piece.f-piece[data-color="white"]',
      32,
      bounds.left - 20,
      bounds.top - 20,
    );
  });

  await expect(page.locator(".spell-potion-marker")).toHaveCount(0);
});

test("Spell Chess derived variants retain potion UI capability", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "spell-chess");
  await page.setInputFiles("#variants-ini", {
    name: "spell-ui-test.ini",
    mimeType: "text/plain",
    buffer: Buffer.from("[spell-ui-test:spell-chess]\n", "utf8"),
  });
  await page.waitForFunction(() =>
    window.ffishlib.variants().split(" ").includes("spell-ui-test"),
  );
  expect(await selectVariantBySearchingTypes(page, "spell-ui-test")).toBe(true);
  await chooseVariant(page, "spell-ui-test");
  await expect(page.locator("#chessground-container-div")).toHaveClass(
    /spell-chess/,
  );

  await expect(
    page.locator('#pocket-bottom piece.j-piece[data-color="white"]'),
  ).toHaveCount(1);
  await page
    .locator('#pocket-bottom piece.j-piece[data-color="white"]')
    .evaluate((piece) =>
      piece.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          isPrimary: true,
          pointerId: 8,
          clientX: 20,
          clientY: 20,
        }),
      ),
    );
  await expect(page.locator(".spell-potion-drag-ghost.j-piece")).toHaveCount(1);
});

test("Spell Chess redraws potion zones after a board flip", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "spell-chess");
  await chooseVariant(page, "spell-chess");
  await page.waitForTimeout(300);

  await enterSetup(page);
  await page.fill(
    "#fen",
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[JJFFFFFjjfffff] w KQkq - 0 1 wf:b3",
  );
  await page.fill("#move", "");
  await page.locator("#setpos").click();
  const before = await page
    .locator(".spell-potion-marker")
    .getAttribute("style");
  await page.locator("#button-flip").click();
  const after = await page
    .locator(".spell-potion-marker")
    .getAttribute("style");

  expect(before).not.toBe(after);
});

test("uploading variants.ini exposes 1d-chess", async ({ page }) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "chess");

  await uploadVariantsIni(page);

  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("1d-chess"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "1d-chess");
  expect(found).toBeTruthy();
});

test("UCI move validator rejects malformed suffix garbage", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "chess");

  const results = await page.evaluate(() => {
    const fge = window.fairyground.BinaryEngineFeature;
    return {
      plain: fge.IsUCIMoveSyntaxCorrect("e2e4"),
      promotion: fge.IsUCIMoveSyntaxCorrect("e7e8q"),
      drop: fge.IsUCIMoveSyntaxCorrect("N@a1"),
      edgeInsert: fge.IsUCIMoveSyntaxCorrect("A@a1,a2"),
      garbage: fge.IsUCIMoveSyntaxCorrect("e2e4xyz123"),
      extra: fge.IsUCIMoveSyntaxCorrect("a10b11++++"),
    };
  });

  expect(results).toEqual({
    plain: true,
    promotion: true,
    drop: true,
    edgeInsert: true,
    garbage: false,
    extra: false,
  });
});

test("forced pass moves resync the engine", async ({ page }) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("ataxx"),
    { timeout: 30000 },
  );
  const found = await selectVariantBySearchingTypes(page, "ataxx");
  expect(found).toBeTruthy();
  await chooseVariant(page, "ataxx");

  await page.waitForFunction(
    () =>
      !!window.stockfish && typeof window.stockfish.postMessage == "function",
    { timeout: 30000 },
  );
  await page.evaluate(() => {
    const originalPostMessage = window.stockfish.postMessage.bind(
      window.stockfish,
    );
    window.__pwPassMessages = [];
    window.stockfish.postMessage = (message) => {
      window.__pwPassMessages.push(String(message));
      return originalPostMessage(message);
    };
  });

  await enterSetup(page);
  await page.fill("#fen", "7/7/7/7/7/7/6p w - - 0 1");
  await page.fill("#move", "");
  await page.locator("#setpos").click();

  await page.evaluate(() => {
    window.__pwPassMessages = [];
  });
  await page.evaluate(() => {
    document.getElementById("passmove").onclick();
  });

  await page.waitForFunction(
    () =>
      Array.isArray(window.__pwPassMessages) &&
      window.__pwPassMessages.some((message) =>
        message.startsWith("position "),
      ) &&
      window.__pwPassMessages.some((message) => message.includes("moves 0000")),
    { timeout: 10000 },
  );

  await expect(page.locator("#move")).toHaveValue("0000");
});

test("selecting argess resets to its black-to-move start position", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("argess"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "argess");
  expect(found).toBeTruthy();
  await chooseVariant(page, "argess");

  await expect(page.locator("#label-stm")).toHaveText("black");
  await expect(page.locator("#currentboardfen")).toContainText(
    "rppppnbk/6qb/7n/7p/PPPP3p/RNPP3p/BQNP3p/KBRP3r b - - 0 1",
  );
});

test("selecting checkers resets to its custom start position", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("checkers"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "checkers");
  expect(found).toBeTruthy();
  await chooseVariant(page, "checkers");

  await expect(page.locator("#label-stm")).toHaveText("white");
  await expect(page.locator("#currentboardfen")).toContainText(
    "1m1m1m1m/m1m1m1m1/1m1m1m1m/8/8/M1M1M1M1/1M1M1M1M/M1M1M1M1 w - - 0 1",
  );
  await expect(page.locator("#gamestatus")).toHaveText("PLAYING_WHITE");
});

test("selecting antiminishogi starts a live game instead of immediate loss", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("antiminishogi"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "antiminishogi");
  expect(found).toBeTruthy();
  await chooseVariant(page, "antiminishogi");

  await expect(page.locator("#label-stm")).toHaveText("white");
  await expect(page.locator("#gamestatus")).toHaveText("PLAYING_WHITE");
  await expect(page.locator("#gameresult")).toHaveValue("");
});

test("selecting battleotk starts a live game instead of immediate terminal state", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("battleotk"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "battleotk");
  expect(found).toBeTruthy();
  await chooseVariant(page, "battleotk");

  await expect(page.locator("#label-stm")).toHaveText("white");
  await expect(page.locator("#gamestatus")).toHaveText("PLAYING_WHITE");
  await expect(page.locator("#gameresult")).toHaveValue("");
});

test("selecting 6x6atom after variants.ini upload keeps the page live", async ({
  page,
}) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("6x6atom"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "6x6atom");
  expect(found).toBeTruthy();
  await chooseVariant(page, "6x6atom");

  await expect(page.locator("#label-stm")).toHaveText("white");
  await expect(page.locator("#gamestatus")).toHaveText("PLAYING_WHITE");
  await expect(page.locator("#gameresult")).toHaveValue("");
  await expect(page.locator("#currentboardfen")).toContainText(
    "rbqkbr/pppppp/6/6/PPPPPP/RBQKBR w - - 0 1",
  );
  expect(pageErrors).toEqual([]);
});

test("annexation pass button handles 0000 in a no-move position", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("annexation"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "annexation");
  expect(found).toBeTruthy();
  await chooseVariant(page, "annexation");

  // Current 10x10 annexation position: Black must pass, then White can drop on d3.
  const forcedPassFen =
    "***PPPp***/***PPPP***/***PPPP***/PpPppPPPPp/PPpPPPPPPp/PppPPPpPPp/pppppPpPPP/***1pPp***/***pppp***/***ppPP*** b - - 0 30";
  const legalMoves = await page.evaluate((fen) => {
    const position = new window.ffishlib.Board("annexation", fen);
    try {
      return position.legalMoves().trim();
    } finally {
      position.delete();
    }
  }, forcedPassFen);
  expect(legalMoves).toBe("0000");

  await enterSetup(page);
  await page.fill("#fen", forcedPassFen);
  await page.fill("#move", "");
  await page.locator("#setpos").click();
  await expect(page.locator("#label-stm")).toHaveText("black");
  await expect(page.locator("#currentboardfen")).toContainText(forcedPassFen);

  await leaveSetup(page);
  await page.locator("#passmove").click();

  await expect(page.locator("#move")).toHaveValue("0000");
  await expect(page.locator("#label-stm")).toHaveText("white");
  await expect(page.locator("#currentboardfen")).toContainText(
    forcedPassFen.replace(" b - - 0 30", " w - - 1 31"),
  );
});

test("external engine can play 1d-chess after inline VariantPath apply", async ({
  page,
}) => {
  test.setTimeout(60000);

  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "chess");

  await connectExternalEngineBackend(page);
  await loadBlackExternalEngine(page);

  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      typeof window.ffishlib.variants == "function" &&
      window.ffishlib.variants().split(" ").includes("1d-chess"),
    { timeout: 30000 },
  );

  await page.fill("#variantpath-inline", FSF_X_VARIANTS);
  await page.getByRole("button", { name: "Apply VariantPath" }).click();
  await expect(page.locator("#variantpath-status")).toContainText(
    "Applied VariantPath to 1 loaded external engine(s)",
  );

  await page.waitForFunction(() => {
    const engine = window.fairyground.BinaryEngineFeature.second_engine;
    return engine.IsLoaded && engine.Variants.includes("1d-chess");
  });

  const found = await selectVariantBySearchingTypes(page, "1d-chess");
  expect(found).toBeTruthy();
  await chooseVariant(page, "1d-chess");

  const variantSupported = await page.evaluate(() => {
    const fge = window.fairyground.BinaryEngineFeature;
    return fge.second_engine.SetVariant("1d-chess", false);
  });
  expect(variantSupported).toBeTruthy();

  await startGameWithEngineBlack(page, 100);

  await page.evaluate(() => {
    document.getElementById("searchmove").click();
  });
  await page.waitForFunction(() => {
    const select = document.querySelector("#availablemovelist");
    return !!select && select.options.length > 1;
  });
  await page.evaluate(() => {
    const select = document.querySelector("#availablemovelist");
    select.selectedIndex = 1;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.evaluate(() => {
    document.getElementById("makemove").click();
  });

  await page.waitForFunction(
    () => {
      const moveBox = document.querySelector("#move");
      if (!moveBox || typeof moveBox.value != "string") {
        return false;
      }
      return moveBox.value.trim().split(/\s+/).filter(Boolean).length >= 2;
    },
    { timeout: 15000 },
  );
});

test("external engine accepts a Pousse edge insertion", async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1280, height: 1400 });

  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "chess");
  await connectExternalEngineBackend(page);
  await loadBlackExternalEngine(page);
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      window.ffishlib.variants().split(" ").includes("pousse"),
    { timeout: 30000 },
  );

  await page.fill("#variantpath-inline", FSF_X_VARIANTS);
  await page.getByRole("button", { name: "Apply VariantPath" }).click();
  await expect(page.locator("#variantpath-status")).toContainText(
    "Applied VariantPath to 1 loaded external engine(s)",
  );
  await page.waitForFunction(
    () =>
      window.fairyground.BinaryEngineFeature.second_engine.Variants.includes(
        "pousse",
      ),
    { timeout: 15000 },
  );

  const found = await selectVariantBySearchingTypes(page, "pousse");
  expect(found).toBeTruthy();
  await chooseVariant(page, "pousse");
  const variantSupported = await page.evaluate(() =>
    window.fairyground.BinaryEngineFeature.second_engine.SetVariant(
      "pousse",
      false,
    ),
  );
  expect(variantSupported).toBeTruthy();

  await startGameWithEngineBlack(page, 100);
  const source = await page
    .locator("#pocket-bottom piece.a-piece")
    .boundingBox();
  const target = await page
    .locator('.edge-insert-arrow[data-move="A@a1,a2"]')
    .boundingBox();
  await page.mouse.move(
    source.x + source.width / 2,
    source.y + source.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    {
      steps: 10,
    },
  );
  await page.mouse.up();

  await page.waitForFunction(
    () =>
      document.getElementById("move").value.trim().split(/\s+/).filter(Boolean)
        .length >= 2,
    { timeout: 15000 },
  );
  await expect(page.locator("#move")).toHaveValue(/A@a1,a2\s+A@/);
});

test("Y accepts a pocket drop on a visible hex", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib && window.ffishlib.variants().split(" ").includes("y"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "y");
  expect(found).toBeTruthy();
  await chooseVariant(page, "y");
  // Wait for the pocket and board layout before measuring drag coordinates.
  await page.locator("#pocket-top piece.p-piece").hover();

  const geometry = await page.evaluate(() => {
    const board = document.querySelector("#chessground-container-div cg-board");
    const pocketPiece = document.querySelector("#pocket-top piece.p-piece");
    const bounds = board.getBoundingClientRect();
    const pieceBounds = pocketPiece.getBoundingClientRect();
    const radius = 36;
    const hexWidth = Math.sqrt(3) * radius;
    const padding = 6;
    const svgWidth = padding * 2 + hexWidth + 9 * hexWidth + 9 * (hexWidth / 2);
    const svgHeight = padding * 2 + radius * 2 + 9 * (radius * 1.5);
    const scale = bounds.width / svgWidth;
    const renderedTop = (bounds.height - svgHeight * scale) / 2;

    return {
      source: {
        x: pieceBounds.x + pieceBounds.width / 2,
        y: pieceBounds.y + pieceBounds.height / 2,
      },
      target: {
        x: bounds.x + (padding + hexWidth / 2 + 9 * hexWidth) * scale,
        y: bounds.y + renderedTop + (padding + radius) * scale,
      },
    };
  });

  await page.mouse.move(geometry.source.x, geometry.source.y);
  await page.mouse.down();
  await page.mouse.move(geometry.target.x, geometry.target.y, { steps: 10 });
  await page.mouse.up();

  await expect(page.locator("#move")).toHaveValue("P@j10");
  await expect(page.locator("#label-stm")).toHaveText("white");
  await expect(page.locator("#gameresult")).toHaveValue("");
});

test("Pousse completes an edge insertion from a pocket drop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  const dialogs = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      window.ffishlib.variants().split(" ").includes("pousse"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "pousse");
  expect(found).toBeTruthy();
  await chooseVariant(page, "pousse");

  const geometry = await page.evaluate(() => {
    const board = document.querySelector("#chessground-container-div cg-board");
    const pocketPiece = document.querySelector("#pocket-bottom piece.a-piece");
    const bounds = board.getBoundingClientRect();
    const pieceBounds = pocketPiece.getBoundingClientRect();

    return {
      source: {
        x: pieceBounds.x + pieceBounds.width / 2,
        y: pieceBounds.y + pieceBounds.height / 2,
      },
      target: {
        x: bounds.x + (0.25 / 6) * bounds.width,
        y: bounds.y + (5.5 / 6) * bounds.height,
      },
    };
  });

  await page.mouse.move(geometry.source.x, geometry.source.y);
  await page.mouse.down();
  await page.mouse.move(geometry.target.x, geometry.target.y, { steps: 10 });
  await page.mouse.up();

  await expect(page.locator("#move")).toHaveValue("A@a1,a2");
  await expect(page.locator("#label-stm")).toHaveText("black");
  await expect(page.locator("#gameresult")).toHaveValue("");

  const dropFromPocket = async (pocket, move) => {
    const source = await page
      .locator(`#pocket-${pocket} piece.a-piece`)
      .boundingBox();
    const target = await page
      .locator(`.edge-insert-arrow[data-move="${move}"]`)
      .boundingBox();
    await page.mouse.move(
      source.x + source.width / 2,
      source.y + source.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      target.x + target.width / 2,
      target.y + target.height / 2,
      {
        steps: 10,
      },
    );
    await page.mouse.up();
  };

  await dropFromPocket("top", "A@f6,f5");
  await dropFromPocket("bottom", "A@a1,a2");
  await expect(page.locator("#move")).toHaveValue("A@a1,a2 A@f6,f5 A@a1,a2");
  expect(dialogs).toEqual([]);
});

test("Pousse rejects repeated layouts and has a full reserve", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      window.ffishlib.variants().split(" ").includes("pousse"),
    { timeout: 30000 },
  );

  const result = await page.evaluate(() => {
    const board = new window.ffishlib.Board("pousse");
    const moves =
      "A@c1,c2 A@c6,c5 A@c1,c2 A@c6,c5 A@c1,c2 A@c6,c5 A@c1,c2 A@c6,c5 A@c1,c2 A@c6,c5 A@c1,c2 A@c6,c5 A@c1,c2".split(
        " ",
      );
    return {
      pushes: moves.map((move) => board.push(move)),
      whiteReserve: new window.ffishlib.Board("pousse").pocket(true, "a"),
      blackReserve: new window.ffishlib.Board("pousse").pocket(false, "a"),
    };
  });

  expect(result.pushes).toContain(false);
  expect(result.whiteReserve).toHaveLength(30);
  expect(result.blackReserve).toHaveLength(30);
});

test("Crossway exposes only its custom stone", async ({ page }) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      window.ffishlib.variants().split(" ").includes("crossway"),
    { timeout: 30000 },
  );
  await chooseVariant(page, "crossway");
  await expect(
    page.locator("#pocket-top piece, #pocket-bottom piece"),
  ).toHaveCount(1);

  const result = await page.evaluate(() => {
    const board = new window.ffishlib.Board("crossway");
    return {
      pocketRoles: [
        ...document.querySelectorAll("#pocket-top piece, #pocket-bottom piece"),
      ].map((piece) => piece.dataset.role),
      dropTypes: [
        ...new Set(
          board
            .legalMoves()
            .split(" ")
            .filter((move) => move.includes("@"))
            .map((move) => move[0]),
        ),
      ],
    };
  });

  expect(result.pocketRoles).toEqual(["s-piece"]);
  expect(result.dropTypes).toEqual(["S"]);
});

test("Y does not adjudicate an interior three-stone line as a win", async ({
  page,
}) => {
  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib && window.ffishlib.variants().split(" ").includes("y"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "y");
  expect(found).toBeTruthy();
  await chooseVariant(page, "y");

  await enterSetup(page);
  await page.fill("#fen", "");
  await page.fill("#move", "P@h6 P@g4 P@g6 P@h3 P@i6");
  await page.locator("#setpos").click();

  await expect(page.locator("#gamestatus")).toHaveText("PLAYING_WHITE");
  await expect(page.locator("#gameresult")).toHaveValue("");
  await page.evaluate(() => document.getElementById("searchmove").click());
  await page.waitForFunction(
    () =>
      document.querySelector("#availablemovelist").options.length - 1 === 50,
  );
});

test("minihex external Black returns the turn to White", async ({ page }) => {
  test.setTimeout(60000);

  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await waitForVariantOption(page, "chess");
  await connectExternalEngineBackend(page);
  await loadBlackExternalEngine(page);
  await uploadVariantsIni(page);

  await page.fill("#variantpath-inline", FSF_X_VARIANTS);
  await page.getByRole("button", { name: "Apply VariantPath" }).click();
  await page.waitForFunction(
    () => {
      const engine = window.fairyground?.BinaryEngineFeature?.second_engine;
      return (
        engine &&
        engine.IsLoaded &&
        !engine.IsLoading &&
        engine.Variants.includes("minihexchess")
      );
    },
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "minihexchess");
  expect(found).toBeTruthy();
  await chooseVariant(page, "minihexchess");
  expect(
    await page.evaluate(() =>
      window.fairyground.BinaryEngineFeature.second_engine.SetVariant(
        "minihexchess",
        false,
      ),
    ),
  ).toBeTruthy();

  await startGameWithEngineBlack(page, 200);
  await page.evaluate(() => document.getElementById("searchmove").click());
  await page.waitForFunction(() =>
    Array.from(document.querySelector("#availablemovelist").options).some(
      (option) => option.value === "c3d4",
    ),
  );
  await page.evaluate(() => {
    const select = document.querySelector("#availablemovelist");
    const option = Array.from(select.options).find(
      (entry) => entry.value === "c3d4",
    );
    select.selectedIndex = option.index;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    document.getElementById("makemove").click();
  });

  await page.waitForFunction(
    () =>
      document.querySelector("#move").value.trim().split(/\s+/).filter(Boolean)
        .length >= 2,
    { timeout: 15000 },
  );

  await expect(page.locator("#move")).toHaveValue(/^c3d4 /);
  await expect(page.locator("#label-stm")).toHaveText("white");
  await expect(page.locator("#gamestatus")).toHaveText("PLAYING_WHITE");
  await expect(page.locator("#gameresult")).toHaveValue("");
});

test("minihex allows the checked king to escape to c3", async ({ page }) => {
  test.setTimeout(60000);

  await page.goto("/public/", { waitUntil: "domcontentloaded" });
  await uploadVariantsIni(page);
  await page.waitForFunction(
    () =>
      !!window.ffishlib &&
      window.ffishlib.variants().split(" ").includes("minihexchess"),
    { timeout: 30000 },
  );

  const found = await selectVariantBySearchingTypes(page, "minihexchess");
  expect(found).toBeTruthy();
  await chooseVariant(page, "minihexchess");

  await enterSetup(page);
  await page.fill("#fen", "");
  await page.fill("#move", "c3d4 g6d5");
  await page.locator("#setpos").click();

  await expect(page.locator("#gamestatus")).toHaveText("PLAYING_WHITE");
  await expect(page.locator("#gameresult")).toHaveValue("");
  await page.evaluate(() => document.getElementById("searchmove").click());
  await page.waitForFunction(() =>
    Array.from(document.querySelector("#availablemovelist").options).some(
      (option) => option.value === "b2c3",
    ),
  );

  await page.evaluate(() => {
    const select = document.querySelector("#availablemovelist");
    const option = Array.from(select.options).find(
      (entry) => entry.value === "b2c3",
    );
    select.selectedIndex = option.index;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    document.getElementById("makemove").click();
  });

  await expect(page.locator("#move")).toHaveValue("c3d4 g6d5 b2c3");
  await expect(page.locator("#label-stm")).toHaveText("black");
});
