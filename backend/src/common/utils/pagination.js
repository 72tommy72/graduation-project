import Joi from 'joi';

export const MAX_PAGE_SIZE = 50;

/** Reusable query-string schema: ?page=1&limit=20 */
export const paginationSchema = {
  page: Joi.number().integer().min(1).max(10_000).default(1),
  limit: Joi.number().integer().min(1).max(MAX_PAGE_SIZE).default(20),
};

export const toSkip = ({ page, limit }) => (page - 1) * limit;

export const buildPageMeta = ({ page, limit, total }) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
  hasNextPage: page * limit < total,
});
