CREATE TABLE bookmarks (
  owner TEXT NOT NULL,
  dataset TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (owner, dataset)
);
