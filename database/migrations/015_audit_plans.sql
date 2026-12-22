ALTER TABLE quote_catalog ADD CONSTRAINT audit_plan_price CHECK (
  template_key NOT IN ('audit_basic','audit_pro','audit_corporate')
  OR (currency='UF' AND unit='fixed' AND rate > 0)
);
CREATE UNIQUE INDEX quote_audit_plan_key ON quote_catalog(template_key)
  WHERE template_key IN ('audit_basic','audit_pro','audit_corporate');
INSERT INTO quote_catalog(name,currency,unit,rate,template_key) VALUES
('Auditoría web básica','UF','fixed',7,'audit_basic'),
('Auditoría web profesional','UF','fixed',15,'audit_pro'),
('Auditoría web corporativa','UF','fixed',25,'audit_corporate');
