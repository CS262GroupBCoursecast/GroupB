/**
 * #302: run every test in Michigan time. Our machines are in Eastern time
 * but CI runs in UTC, where date bugs that move a day in Michigan stay
 * hidden. Jest's global setup runs before its workers start, so they all
 * inherit this.
 */
module.exports = () => {
  process.env.TZ = 'America/Detroit';
};
