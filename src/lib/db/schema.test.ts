import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  account,
  clothingItems,
  session,
  user,
  verification,
} from "./schema";

function columnsOf(table: Parameters<typeof getTableConfig>[0]) {
  return Object.fromEntries(
    getTableConfig(table).columns.map((column) => [column.name, column]),
  );
}

describe("database schema", () => {
  it("declares the Better Auth and wardrobe tables", () => {
    expect(getTableConfig(user).name).toBe("user");
    expect(getTableConfig(session).name).toBe("session");
    expect(getTableConfig(account).name).toBe("account");
    expect(getTableConfig(verification).name).toBe("verification");
    expect(getTableConfig(clothingItems).name).toBe("clothing_items");
  });

  it("enforces required identity columns and unique emails", () => {
    const columns = columnsOf(user);

    expect(columns.id.primary).toBe(true);
    expect(columns.name.notNull).toBe(true);
    expect(columns.email.notNull).toBe(true);
    expect(columns.email.isUnique).toBe(true);
    expect(columns.email_verified.notNull).toBe(true);
    expect(columns.email_verified.default).toBe(false);
    expect(columns.image.notNull).toBe(false);
  });

  it("maintains timestamps on every mutable row", () => {
    const tables = [user, session, account, verification, clothingItems];

    for (const table of tables) {
      const columns = columnsOf(table);

      expect(columns.created_at.hasDefault).toBe(true);
      expect(columns.updated_at.onUpdateFn).toEqual(expect.any(Function));
      expect(columns.updated_at.onUpdateFn?.()).toBeInstanceOf(Date);
    }
  });

  it("cascades owner deletion through every user-owned table", () => {
    for (const table of [session, account, clothingItems]) {
      const [foreignKey] = getTableConfig(table).foreignKeys;
      const reference = foreignKey.reference();

      expect(foreignKey.onDelete).toBe("cascade");
      expect(reference.foreignTable).toBe(user);
      expect(reference.columns.map((column) => column.name)).toEqual([
        "user_id",
      ]);
      expect(reference.foreignColumns.map((column) => column.name)).toEqual([
        "id",
      ]);
    }
  });

  it("indexes session and account lookups by user", () => {
    expect(
      getTableConfig(session).indexes.map((item) => item.config.name),
    ).toEqual(["session_user_id_idx"]);
    expect(
      getTableConfig(account).indexes.map((item) => item.config.name),
    ).toEqual(["account_user_id_idx"]);
    expect(
      getTableConfig(verification).indexes.map((item) => item.config.name),
    ).toEqual(["verification_identifier_idx"]);
  });

  it("indexes wardrobe reads by owner and category", () => {
    expect(
      getTableConfig(clothingItems).indexes.map((item) => item.config.name),
    ).toEqual([
      "clothing_items_user_id_idx",
      "clothing_items_user_category_idx",
    ]);
  });

  it("gives wardrobe entries safe collection defaults", () => {
    const columns = columnsOf(clothingItems);

    expect(columns.descriptors.notNull).toBe(true);
    expect(columns.descriptors.hasDefault).toBe(true);
    expect(columns.description.notNull).toBe(true);
    expect(columns.description.default).toBe("");
    expect(columns.user_id.notNull).toBe(true);
  });
});
