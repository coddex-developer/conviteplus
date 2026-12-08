/** Keep Google's documented dataLayer command format (an Arguments object),
 * not an Array, which is a different command representation for tag consumers.
 * This is the sole lint exception for that external protocol.
 */
export function createGoogleTagQueue(dataLayer: unknown[]): (...args: unknown[]) => void {
  return function () {
    // eslint-disable-next-line prefer-rest-params -- Google's gtag bootstrap queues the Arguments object.
    dataLayer.push(arguments);
  };
}
