-- Филиал бойынша тағам жеңілдіктері (бір рет)
ALTER TABLE dishes
    ADD COLUMN branch_discounts_json JSON NULL AFTER price;
