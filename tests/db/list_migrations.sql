-- รายการ migration ในฐานข้อมูลจริง: เทียบกับ ls supabase/migrations/*.sql (ต้องตรงกันทุกบรรทัด)
select version || '_' || name || '.sql' as file from supabase_migrations.schema_migrations order by version;
