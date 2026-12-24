// TODO: import tables and getDb when the project needs seed data.

async function seed() {
  console.log("No seed data is required; rooms are created by players.");

  // TODO: insert seed data, e.g.
  // await db.insert(schema.posts).values([
  //   { title: "First post", content: "Hello world" },
  // ]);

  console.log("Done.");
  process.exit(0); // close MySQL connection pool
}

seed();
