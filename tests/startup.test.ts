import { expect, it } from 'vitest';
import { openDatabase } from '../src/server/db/index.ts';
import { bookings } from '../src/server/db/schema.ts';
import { createDemoStudio } from '../src/server/demo.ts';
import { createEmptyDatabase } from './helpers.ts';

it('несколько копий сервера стартуют разом, а таблицы и демо-студия создаются один раз', async () => {
  const url = await createEmptyDatabase();

  const copies = await Promise.all(
    Array.from({ length: 5 }, async () => {
      const database = await openDatabase(url, 2);
      await createDemoStudio(database.db);
      return database;
    }),
  );

  expect(await copies[0]!.db.$count(bookings)).toBe(9);
  await Promise.all(copies.map((copy) => copy.close()));
});
