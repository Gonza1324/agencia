-- Commit the new enum values before using them in functions and constraints.
alter type public.account_movement_type add value 'credit_payout';
alter type public.cash_movement_type add value 'credit_payout';
