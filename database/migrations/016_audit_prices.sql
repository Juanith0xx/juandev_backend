UPDATE quote_catalog
SET rate = CASE template_key
  WHEN 'audit_basic' THEN 3
  WHEN 'audit_pro' THEN 5
  WHEN 'audit_corporate' THEN 7
END
WHERE template_key IN ('audit_basic', 'audit_pro', 'audit_corporate');
