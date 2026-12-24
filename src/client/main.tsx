import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createBrowserRouter,
  isRouteErrorResponse,
  Outlet,
  ScrollRestoration,
  useRouteError,
} from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { RequestError } from './api.ts';
import { Page, Title } from './layout.tsx';
import { Login, Register } from './pages/AdminAuth.tsx';
import { AdminBookings, adminBookingsLoader } from './pages/AdminBookings.tsx';
import { AdminSchedule, adminScheduleLoader } from './pages/AdminSchedule.tsx';
import { AdminWebhooks, adminWebhooksLoader } from './pages/AdminWebhooks.tsx';
import { Calendar, calendarLoader, calendarShouldRevalidate } from './pages/Calendar.tsx';
import { Home } from './pages/Home.tsx';
import { MyBookings, myBookingsLoader } from './pages/MyBookings.tsx';
import { ButtonLink } from './ui.tsx';
import './styles.css';

const Layout = () => (
  <>
    <ScrollRestoration />
    <Outlet />
  </>
);

function ErrorPage() {
  const error = useRouteError();
  const message =
    error instanceof RequestError
      ? error.message
      : isRouteErrorResponse(error) && error.status === 404
        ? 'Такой страницы нет'
        : 'Что-то пошло не так. Обновите страницу';
  return (
    <Page>
      <Title>{message}</Title>
      <ButtonLink to="/">На главную</ButtonLink>
    </Page>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <p className="p-6 text-center text-slate-600">Загружаем…</p>,
    children: [
      { path: '/', element: <Home /> },
      { path: '/register', element: <Register /> },
      { path: '/login', element: <Login /> },
      { path: '/admin', loader: adminBookingsLoader, element: <AdminBookings /> },
      { path: '/admin/schedule', loader: adminScheduleLoader, element: <AdminSchedule /> },
      { path: '/admin/webhooks', loader: adminWebhooksLoader, element: <AdminWebhooks /> },
      {
        path: '/b/:slug',
        loader: calendarLoader,
        shouldRevalidate: calendarShouldRevalidate,
        element: <Calendar />,
      },
      { path: '/my', loader: myBookingsLoader, element: <MyBookings /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
