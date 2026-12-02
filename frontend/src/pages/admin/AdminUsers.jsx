import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { btnSoft, Card, ErrorCard, Loading } from '../../components/ui.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useFields } from '../../hooks/useFields.js';
import { cx, dateText, dateTimeText } from '../../lib/format.js';
import UserDetails from './UserDetails.jsx';
import { t } from '../../i18n/index.jsx';

const COLUMNS = ['Name', 'Email', 'Role', 'Status', 'Health profile', 'Last login', 'Joined'];
const control = 'h-10 rounded-[10px] bg-surface-container-low text-label-md';

/** "?search=…&role=…" without the empty values. */
const toQuery = (values) => new URLSearchParams(Object.entries(values).filter(([, v]) => String(v).trim() !== '')).toString();

function Badge({ ok, yes, no }) {
  return <span className={cx('px-2 py-0.5 rounded-full text-caption', ok ? 'bg-[#E8F5EE] text-[#1F7A4D]' : 'bg-[#FEF3DC] text-[#8B580D]')}>{ok ? yes : no}</span>;
}

function Filters({ initial }) {
  const navigate = useNavigate();
  const [values, bind] = useFields(initial);
  const apply = (next) => navigate(`/admin/users?${toQuery(next)}`);
  // A drop-down applies at once.
  const select = (name) => ({
    ...bind(name),
    name,
    'aria-label': t(name === 'role' ? 'Role' : 'Status'),
    className: control,
    onChange: (event) => {
      bind(name).onChange(event);
      apply({ ...values, [name]: event.target.value });
    },
  });

  return (
    <Card>
      <form
        className="flex flex-wrap gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          apply(values);
        }}
      >
        <input name="search" maxLength="100" placeholder={t('Search by name or email')} {...bind('search')} className="h-10 px-3 rounded-[10px] bg-surface-container-low flex-1 min-w-[200px]" />
        <select {...select('confirmed')}>
          <option value="">{t('All statuses')}</option>
          <option value="true">{t('Confirmed')}</option>
          <option value="false">{t('Pending')}</option>
        </select>
        <select {...select('role')}>
          <option value="">{t('All roles')}</option>
          <option value="user">{t('User')}</option>
          <option value="admin">{t('Administrator')}</option>
        </select>
        <button type="submit" className="h-10 px-5 rounded-[10px] bg-primary-container text-on-primary text-label-md">{t('Search')}</button>
        <Link to="/admin/users" className="h-10 px-3 flex items-center text-label-md text-primary-container">{t('Reset filters')}</Link>
      </form>
    </Card>
  );
}

export default function AdminUsers() {
  const [params] = useSearchParams();
  const pick = (name, allowed) => (allowed.includes(params.get(name)) ? params.get(name) : '');
  const filters = {
    search: params.get('search') ?? '',
    confirmed: pick('confirmed', ['true', 'false']),
    role: pick('role', ['user', 'admin']),
  };
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const query = toQuery({ ...filters, page, limit: 10 });
  const { data: response, error, retry } = useAsync(() => api(`/admin/users?${query}`), [query]);
  const [selected, setSelected] = useState(null);
  const pageLink = (n) => `/admin/users?${toQuery({ ...filters, page: n })}`;

  let table = <Loading />;
  if (error) table = <ErrorCard error={error} onRetry={retry} />;
  else if (response) {
    const { data, meta } = response;
    table = (
      <>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-body-sm whitespace-nowrap">
            <thead className="text-on-surface-variant">
              <tr>{COLUMNS.map((column) => <th key={column} className="p-2 font-medium">{t(column)}</th>)}</tr>
            </thead>
            <tbody>
              {data.users.map((user) => (
                <tr key={user.id} data-testid="user-row" onClick={() => setSelected(user.id)} className="border-t border-outline-variant/40 hover:bg-surface-container-low cursor-pointer">
                  <td className="p-2"><button type="button" className="text-primary-container font-medium">{user.userName}</button></td>
                  <td className="p-2">{user.email}</td>
                  <td className="p-2">{t(user.role === 'admin' ? 'Administrator' : 'User')}</td>
                  <td className="p-2"><Badge ok={user.isConfirmed} yes={t('Confirmed')} no={t('Pending')} /></td>
                  <td className="p-2"><Badge ok={user.healthProfileComplete} yes={t('Complete')} no={t('Incomplete')} /></td>
                  <td className="p-2">{user.lastLoginAt ? dateTimeText(user.lastLoginAt) : t('Never')}</td>
                  <td className="p-2">{dateText(user.createdAt)}</td>
                </tr>
              ))}
              {data.users.length === 0 && (
                <tr><td colSpan="7" className="p-4 text-center">{t('No users found.')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between items-center mt-4">
          <span className="text-caption text-on-surface-variant">{t('Page {page} of {pages} · users: {count}', { page: meta.page, pages: meta.totalPages, count: meta.total })}</span>
          <div className="flex gap-2">
            {meta.page > 1 && <Link className={btnSoft} to={pageLink(meta.page - 1)}>{t('Previous')}</Link>}
            {meta.hasNextPage && <Link className={btnSoft} to={pageLink(meta.page + 1)}>{t('Next')}</Link>}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-headline-lg">{t('Users')}</h1>
        <p className="text-on-surface-variant">{t('Registered accounts (read-only).')}</p>
      </div>
      {/* The key resets the inputs when the address changes (e.g. "Reset filters"). */}
      <Filters key={toQuery(filters)} initial={filters} />
      <div className="flex flex-col xl:flex-row gap-6 items-start">
        <Card className="flex-1 min-w-0 w-full">{table}</Card>
        {selected && <UserDetails userId={selected} onClose={() => setSelected(null)} />}
      </div>
    </div>
  );
}
