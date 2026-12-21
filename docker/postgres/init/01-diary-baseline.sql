-- The first API migration expects the pre-Mercury diary table to exist.
CREATE TABLE diary_entry (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "bristolType" smallint NOT NULL,
    color varchar(20) NOT NULL,
    "hasPain" boolean NOT NULL DEFAULT false,
    "painLevel" smallint,
    "userId" varchar(36) NOT NULL DEFAULT 'anonymous',
    foods text NOT NULL DEFAULT '[]',
    "mealNote" varchar(200),
    "menstrualDay" smallint,
    "hadEnoughSleep" boolean NOT NULL DEFAULT false,
    overate boolean NOT NULL DEFAULT false,
    memo varchar(300),
    "recordedAt" timestamptz NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now()
);
