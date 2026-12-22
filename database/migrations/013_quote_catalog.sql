CREATE TABLE quote_catalog (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(52) NOT NULL CHECK (length(trim(name)) > 0),
  currency text NOT NULL CHECK (currency IN ('CLP','UF')),
  unit text NOT NULL CHECK (unit IN ('fixed','hour')),
  rate numeric(11,2) NOT NULL CHECK (rate BETWEEN 0 AND 999999999),
  active boolean NOT NULL DEFAULT true,
  template_order smallint UNIQUE,
  CHECK (currency <> 'CLP' OR rate = trunc(rate)),
  CHECK (template_order IS NULL OR currency = 'CLP')
);
CREATE UNIQUE INDEX quote_catalog_name ON quote_catalog (lower(name), currency, unit);
INSERT INTO quote_catalog (name, currency, unit, rate, template_order) VALUES
('Levantamiento y arquitectura web','CLP','fixed',350000,1),
('Diseño UI/UX responsive','CLP','fixed',650000,2),
('Desarrollo Next.js, React, Tailwind y Framer Motion','CLP','fixed',1550000,3),
('Migración y adaptación de contenidos','CLP','fixed',550000,4),
('Configuración SEO y metadatos','CLP','fixed',300000,5),
('Configuración y despliegue en Vercel','CLP','fixed',200000,6),
('Pruebas y ajustes','CLP','fixed',200000,7);
