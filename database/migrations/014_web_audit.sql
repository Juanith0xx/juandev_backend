ALTER TABLE quote_catalog ADD COLUMN template_key text;
UPDATE quote_catalog SET template_key='modernization' WHERE template_order IS NOT NULL;
ALTER TABLE quote_catalog ALTER COLUMN rate DROP NOT NULL;
ALTER TABLE quote_catalog ADD CONSTRAINT pending_audit_rate
  CHECK (rate IS NOT NULL OR template_key IS NOT DISTINCT FROM 'audit');
INSERT INTO quote_catalog (name,currency,unit,template_key,template_order) VALUES
('Inventario de páginas y objetivos','CLP','fixed','audit',101),
('Auditoría de rendimiento web','CLP','fixed','audit',102),
('Revisión de SEO técnico e indexación','CLP','fixed','audit',103),
('Evaluación de accesibilidad y navegación móvil','CLP','fixed','audit',104),
('Revisión de formularios y conversión','CLP','fixed','audit',105),
('Informe priorizado y reunión de resultados','CLP','fixed','audit',106);
