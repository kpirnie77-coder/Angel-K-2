-- Full-text search vector for Organization, maintained by trigger so Prisma
-- can keep the column declared as Unsupported("tsvector").
CREATE OR REPLACE FUNCTION organization_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW."searchVector" :=
      setweight(to_tsvector('english', unaccent(coalesce(NEW.name, ''))), 'A')
   || setweight(to_tsvector('english', unaccent(coalesce(NEW."legalName", ''))), 'A')
   || setweight(to_tsvector('english', unaccent(coalesce(NEW.city, '') || ' ' || coalesce(NEW.county, ''))), 'B')
   || setweight(to_tsvector('english', unaccent(coalesce(NEW.description, ''))), 'C');
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER organization_search_vector_trigger
BEFORE INSERT OR UPDATE OF name, "legalName", city, county, description
ON "Organization"
FOR EACH ROW EXECUTE FUNCTION organization_search_vector_update();

-- Trigram index on attorney names for fuzzy people search.
CREATE INDEX "Attorney_fullName_trgm_idx" ON "Attorney" USING GIN ("fullName" gin_trgm_ops);
