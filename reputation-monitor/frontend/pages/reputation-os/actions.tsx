/**
 * Legacy DDR route — retired and replaced by OD™ (Origin Detection Engine).
 *
 * The DDR ("Action Intelligence") module has been superseded by the OD console
 * at /reputation-os/od. This route now performs a permanent server-side
 * redirect so any existing deep links continue to resolve. The underlying
 * action-recommendation API + lib remain in place (still covered by tests and
 * usable by other surfaces); only the user-facing module has moved.
 */
import type { GetServerSideProps } from "next";

export const getServerSideProps: GetServerSideProps = async () => {
  return {
    redirect: {
      destination: "/reputation-os/od",
      permanent: true,
    },
  };
};

// Never rendered — the redirect fires server-side first.
export default function RetiredDDRRedirect() {
  return null;
}
