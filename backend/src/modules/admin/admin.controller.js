import { sendSuccess } from '../../common/utils/response.js';
import { toAdminListUser, toPublicUser } from '../users/user.serializer.js';
import * as adminService from './admin.service.js';

export const listUsers = async (req, res) => {
  const { items, meta } = await adminService.listUsers(req.validated.query);
  sendSuccess(res, { data: { users: items.map(toAdminListUser) }, meta });
};

export const getUser = async (req, res) => {
  const { user, scanCount } = await adminService.getUser(req.validated.params.userId);
  sendSuccess(res, { data: { user: toPublicUser(user), scanCount } });
};

export const getStats = async (req, res) => {
  sendSuccess(res, { data: await adminService.getStats() });
};
